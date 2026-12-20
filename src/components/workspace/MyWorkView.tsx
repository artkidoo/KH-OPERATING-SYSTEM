import React, { useEffect, useMemo, useState, Suspense } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { ArtistReleasePlan, Release } from "../../types";
import { resolveCanonicalReleaseLinks } from "../../utils/releaseOperations";
import { isReleaseOwnedAsset } from "../../utils/assetOwnership";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { AttentionBeacon } from "./AttentionBeacon";
import {
  RequestListSkeleton,
  ReviewRoomSkeleton,
  WorkspaceModuleSkeleton,
} from "../skeletons/ModuleSkeletons";
import {
  ArrowRight,
  CheckCircle2,
  Disc3,
  FolderKanban,
  LayoutGrid,
  LibraryBig,
  Plus,
  ShieldCheck,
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

export function MyWorkView({
  initialSubTab = "work-desk",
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
  const [evergreenAwaitingItems, setEvergreenAwaitingItems] = useState<any[]>([]);
  const [releasePlansById, setReleasePlansById] = useState<Record<string, ArtistReleasePlan>>({});

  const primaryTab: PrimaryWorkTab = mapInitialPrimaryTab(subTab);

  useEffect(() => {
    setSubTab(initialSubTab);
    if (initialSubTab === "review") {
      setWorkFilter("needs_attention");
    } else if (
      initialSubTab === "overview" ||
      initialSubTab === "work-desk" ||
      initialSubTab === "requests" ||
      initialSubTab === "projects"
    ) {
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
    () => releases.filter((r) => !r.archived && r.status !== "cancelled"),
    [releases]
  );

  useEffect(() => {
    let active = true;
    const wsId = activeWorkspace?.id;
    if (!wsId) return;

    // Fetch jobs and strictly non-release Evergreen items for review notifications
    Promise.all([
      api.productionJobs.list(wsId).catch(() => ({ jobs: [] })),
      api.promotionDeliverables.list(wsId).catch(() => ({ items: [] })),
    ]).then(([jobsRes, evergreenRes]) => {
      if (!active) return;
      setAllJobs(jobsRes.jobs || []);
      const awaiting = (evergreenRes.items || []).filter(
        (it: any) =>
          !it.releaseId &&
          (it.statusKey === "awaiting_review" || it.statusKey === "revision_requested")
      );
      setEvergreenAwaitingItems(awaiting);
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

  const jobsNeedingAction = useMemo(
    () =>
      allJobs.filter(
        (j) =>
          j.status === "CLIENT_REVIEW" ||
          j.status === "REVISION_REQUESTED" ||
          j.status === "AWAITING_CLARIFICATION"
      ),
    [allJobs]
  );

  const completedJobs = useMemo(
    () => allJobs.filter((j) => j.status === "APPROVED" || j.status === "DELIVERED"),
    [allJobs]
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
    jobsNeedingAction.length + evergreenAwaitingItems.length + releaseCoverProofs.length;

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

  // Strictly non-release delivered creative work & direct uploads
  const nonReleaseLibraryAssets = useMemo(
    () =>
      assets
        .filter((a: any) => a.archived !== true && !a.supersededByAssetId && !isReleaseOwnedAsset(a))
        .sort((a: any, b: any) =>
          String(b.updatedAt || b.createdAt || "").localeCompare(
            String(a.updatedAt || a.createdAt || "")
          )
        ),
    [assets]
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== "completed"),
    [projects]
  );

  const priorityActions = useMemo(() => {
    const list: {
      id: string;
      tag: string;
      title: string;
      detail: string;
      actionLabel: string;
      tone: "accent" | "amber";
      onAction: () => void;
    }[] = [];

    for (const rel of releaseCoverProofs) {
      list.push({
        id: `cover-proof-${rel.id}`,
        tag: "Cover Proof",
        title: `Review cover artwork for ${rel.title}`,
        detail: "Studio cover artwork proof is ready for approval inside this release.",
        actionLabel: "Review in Release",
        tone: "amber",
        onAction: () => navigateToRelease(rel.id),
      });
    }

    for (const job of jobsNeedingAction) {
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
        onAction: () => {
          setWorkFilter("needs_attention");
          setSubTab("review");
        },
      });
    }

    for (const item of evergreenAwaitingItems.slice(0, 3)) {
      list.push({
        id: `eg-review-${item.id}`,
        tag: "Evergreen Review",
        title: item.title,
        detail: item.category || "Evergreen Content Engine deliverable",
        actionLabel: "Open Content Engine",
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
          tag: "Release Action",
          title: `${rel.title} needs cover artwork`,
          detail: "Upload cover art, choose a dropped cover, or request artwork inside the release.",
          actionLabel: "Open Release",
          tone: "accent",
          onAction: () => navigateToRelease(rel.id),
        });
      } else if (!readiness.hasAudio) {
        list.push({
          id: `missing-audio-${rel.id}`,
          tag: "Release Action",
          title: `${rel.title} needs master audio`,
          detail: "Attach master audio inside this release to unlock rollout checks.",
          actionLabel: "Open Release",
          tone: "accent",
          onAction: () => navigateToRelease(rel.id),
        });
      }
    }

    return list.slice(0, 6);
  }, [
    releaseCoverProofs,
    jobsNeedingAction,
    evergreenAwaitingItems,
    activeReleases,
    assets,
    releasePlansById,
  ]);

  const completedCount = completedJobs.length + completedRequests.length;
  const activeCount =
    allJobs.filter((j) =>
      ["SUBMITTED", "TRIAGED", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_REVIEW"].includes(j.status)
    ).length +
    activeRequests.length +
    activeProjects.length;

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
      count: activeCount + awaitingReviewCount,
      highlight: awaitingReviewCount > 0,
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
    },
    {
      id: "library",
      label: "Library",
      count: nonReleaseLibraryAssets.length,
      icon: <LibraryBig className="w-3.5 h-3.5" />,
    },
  ];

  const selectedReviewProject =
    reviewProjectId === "__ALL__"
      ? null
      : projects.find((p) => p.id === reviewProjectId) || null;

  return (
    <div className="space-y-5">
      {/* Strictly 2 Primary Tabs: Work Desk & Library */}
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
                    setSubTab("work-desk");
                    if (workFilter === "needs_attention") setSubTab("review");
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
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono tabular-nums shrink-0 ${
                      active
                        ? "bg-white/20 text-white"
                        : tab.highlight
                        ? "bg-amber-500/15 text-amber-500"
                        : "text-[var(--bento-subtle)]"
                    }`}
                  >
                    {tab.highlight && (
                      <AttentionBeacon tone={active ? "amber" : "red"} size="xs" />
                    )}
                    <span>{tab.count}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setWorkFilter("active");
            setSubTab("requests");
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3.5 py-2 min-h-[40px] text-xs font-bold text-white cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Studio Request</span>
        </button>
      </div>

      {/* Filter Bar inside Work Desk: Active | Needs Your Attention | Completed */}
      {primaryTab === "work-desk" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "active", label: "Active", count: activeCount },
                { id: "needs_attention", label: "Needs Your Attention", count: awaitingReviewCount },
                { id: "completed", label: "Completed", count: completedCount },
              ] as const
            ).map((flt) => (
              <button
                key={flt.id}
                type="button"
                onClick={() => {
                  setWorkFilter(flt.id);
                  if (flt.id === "needs_attention") setSubTab("review");
                  else setSubTab("work-desk");
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  workFilter === flt.id && subTab !== "requests" && subTab !== "projects"
                    ? "bg-[var(--bento-elevated)] border border-[var(--accent-border)] text-[var(--bento-text)]"
                    : "border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {flt.id === "needs_attention" && flt.count > 0 && (
                  <AttentionBeacon tone="amber" size="xs" />
                )}
                <span>
                  {flt.label}
                  {flt.count > 0 ? ` (${flt.count})` : ""}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSubTab("requests")}
              className={`rounded-lg px-2.5 py-1.5 font-semibold cursor-pointer ${
                subTab === "requests"
                  ? "text-[var(--accent-pill-text)] underline"
                  : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              Requests{activeRequests.length > 0 ? ` (${activeRequests.length})` : ""}
            </button>
            {projects.length > 0 && (
              <button
                type="button"
                onClick={() => setSubTab("projects")}
                className={`rounded-lg px-2.5 py-1.5 font-semibold cursor-pointer ${
                  subTab === "projects"
                    ? "text-[var(--accent-pill-text)] underline"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                Projects ({projects.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: WORK DESK (ACTIVE / COMPLETED)                                 */}
      {/* ===================================================================== */}
      {(subTab === "overview" || subTab === "work-desk") && (
        <div className="workspace-page space-y-5">
          {workFilter !== "completed" ? (
            <>
              {/* Priority Action Queue */}
              {priorityActions.length > 0 ? (
                <section aria-label="Needs Your Action" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                      Action Queue ({priorityActions.length})
                    </h2>
                    {awaitingReviewCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setWorkFilter("needs_attention");
                          setSubTab("review");
                        }}
                        className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        Open Approvals Room →
                      </button>
                    )}
                  </div>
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
                </section>
              ) : (
                <div className="bento-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-[var(--bento-text)]">
                        Work Desk is clear
                      </p>
                      <p className="text-xs text-[var(--bento-muted)]">
                        No open studio proofs or urgent release blockers right now. Release kits stay inside their owning release.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.("releases")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                    >
                      <Disc3 className="w-3.5 h-3.5" />
                      <span>Open Releases</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.("promotion-deliverables")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                    >
                      <span>Evergreen Engine</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Active Studio Requests (only shown when non-empty) */}
              {activeRequests.length > 0 && (
                <section aria-label="Active Studio Requests" className="bento-card p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                      Active Studio Requests ({activeRequests.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSubTab("requests")}
                      className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      Manage All →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {activeRequests.slice(0, 6).map((req) => {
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
                                    {linkedRel.title}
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
                </section>
              )}

              {/* Active Projects (only shown when non-empty) */}
              {activeProjects.length > 0 && (
                <section aria-label="Active Projects" className="bento-card p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span>Active Projects ({activeProjects.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSubTab("projects")}
                      className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      Open Projects →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeProjects.slice(0, 4).map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          onOpenProject(proj.id);
                          setSubTab("projects");
                        }}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/50 hover:border-[var(--accent-border)] p-3 text-left transition-colors cursor-pointer space-y-1"
                      >
                        <p className="text-xs font-bold text-[var(--bento-text)] truncate">{proj.title}</p>
                        <p className="text-[10px] font-mono uppercase text-[var(--bento-muted)]">
                          {proj.status?.replace(/_/g, " ") || "Active"}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            /* COMPLETED FILTER VIEW */
            <section aria-label="Completed Work" className="bento-card p-4 sm:p-5 space-y-3">
              <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                Completed Requests &amp; Delivered Jobs ({completedCount})
              </h2>
              {completedRequests.length === 0 && completedJobs.length === 0 ? (
                <p className="text-xs text-[var(--bento-muted)] py-4">
                  Delivered studio requests and approved production jobs will appear here.
                </p>
              ) : (
                <div className="space-y-2">
                  {completedRequests.map((req) => (
                    <div
                      key={`creq-${req.id}`}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/50 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                          {req.title || req.serviceName}
                        </p>
                        <p className="text-[10px] font-mono text-emerald-400 uppercase">
                          Request · {String(req.lifecycleStatus || req.status || "COMPLETED").replace(/_/g, " ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubTab("requests")}
                        className="text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                      >
                        View
                      </button>
                    </div>
                  ))}
                  {completedJobs.map((job) => (
                    <div
                      key={`cjob-${job.id}`}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/50 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                          {job.title || "Delivered Job"}
                        </p>
                        <p className="text-[10px] font-mono text-emerald-400 uppercase">
                          Job · {String(job.status || "DELIVERED").replace(/_/g, " ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (job.releaseId) navigateToRelease(job.releaseId);
                          else setSubTab("library");
                        }}
                        className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer shrink-0"
                      >
                        {job.releaseId ? "Open Release" : "Open Library"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-VIEWS: REQUESTS / REVIEW & APPROVALS / PROJECTS / LIBRARY         */}
      {/* ===================================================================== */}
      {subTab !== "overview" && subTab !== "work-desk" && (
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
              {(releaseCoverProofs.length > 0 || evergreenAwaitingItems.length > 0) && (
                <div className="bento-card p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400">
                      Pending Release Cover Proofs &amp; Evergreen Reviews
                    </p>
                    <span className="text-[11px] font-mono text-[var(--bento-muted)]">
                      {releaseCoverProofs.length + evergreenAwaitingItems.length} waiting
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
                            Ready for review inside this release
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
                    {evergreenAwaitingItems.map((item) => (
                      <div
                        key={`rev-eg-${item.id}`}
                        className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                            {item.title}
                          </p>
                          <p className="text-[10px] font-mono text-amber-300 truncate">
                            Evergreen Content Engine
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
                          Deliverables Review Room
                        </p>
                        <p className="text-xs text-[var(--bento-muted)]">
                          Review staging proofs, answer studio brief clarifications, and approve deliverables.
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
                    Nothing Waiting for Approval
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                    When KeedoHub Studio delivers proofs for review, you can compare versions, leave notes, and approve them here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubTab("requests")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Studio Request
                  </button>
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

          {subTab === "library" && <LibraryView onNotify={onNotify} />}
        </Suspense>
      )}
    </div>
  );
}
