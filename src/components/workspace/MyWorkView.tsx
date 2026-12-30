import React, { useEffect, useMemo, useState, Suspense } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import {
  computeWorkStage,
  formatShortDate,
  formatStatusLabel,
  isNonReleaseLibraryAsset,
  isNonReleaseWorkJob,
  type WorkLifecycleTone,
} from "./myWorkHelpers";
import {
  RequestListSkeleton,
  ReviewRoomSkeleton,
  WorkspaceModuleSkeleton,
} from "../skeletons/ModuleSkeletons";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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

export type MyWorkSubTab =
  | "work-desk"
  | "overview"
  | "requests"
  | "review"
  | "projects"
  | "library";

type PrimaryWorkTab = "work-desk" | "library";
type DeskSubView = "overview" | "requests" | "review" | "projects";
type ActiveWorkFilter = "all" | "requests" | "projects";

function mapInitialPrimaryTab(tab: MyWorkSubTab): PrimaryWorkTab {
  return tab === "library" ? "library" : "work-desk";
}

function toneTextClass(tone: WorkLifecycleTone): string {
  switch (tone) {
    case "amber":
      return "text-amber-600 dark:text-amber-400";
    case "red":
      return "text-red-600 dark:text-red-400";
    case "emerald":
      return "text-emerald-600 dark:text-emerald-400";
    case "sky":
      return "text-sky-600 dark:text-sky-400";
    default:
      return "text-[var(--bento-muted)]";
  }
}

function toneBarClass(tone: WorkLifecycleTone): string {
  switch (tone) {
    case "amber":
      return "bg-amber-500";
    case "red":
      return "bg-[var(--accent-signal,#FF1E1E)]";
    case "emerald":
      return "bg-emerald-500";
    case "sky":
      return "bg-sky-500";
    default:
      return "bg-[var(--bento-subtle)]";
  }
}

function extractClarificationSnippet(job: any): string | null {
  if (Array.isArray(job?.clarifications)) {
    const open = job.clarifications.find(
      (c: any) => String(c?.status || "").toLowerCase() === "open" && typeof c?.prompt === "string" && c.prompt.trim()
    );
    if (open) return open.prompt.trim();
  }
  const candidates = [
    job?.clarificationRequest?.message,
    job?.clarificationRequest?.question,
    job?.clarificationMessage,
    job?.metadata?.clarificationNote,
    job?.metadata?.clarificationQuestion,
  ];
  for (const raw of candidates) {
    if (typeof raw === "string" && raw.trim()) {
      return raw.trim();
    }
  }
  return null;
}

function extractRevisionSnippet(job: any): string | null {
  if (Array.isArray(job?.revisions) && job.revisions.length > 0) {
    const active = [...job.revisions]
      .reverse()
      .find((r: any) => r?.status === "OPEN" || r?.status === "IN_PROGRESS") ||
      job.revisions[job.revisions.length - 1];
    const text = active?.requestedChanges || active?.reason;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  return null;
}

function resolveJobDisplayTitle(job: any, requests: any[], fallback: string): string {
  const reqId = job?.requestId || job?.creativeRequestId;
  const linked = reqId ? requests.find((r: any) => r.id === reqId) : null;
  return (
    (linked?.title && String(linked.title).trim()) ||
    (job?.title && String(job.title).trim()) ||
    (job?.serviceName && String(job.serviceName).trim()) ||
    (linked?.serviceName && String(linked.serviceName).trim()) ||
    fallback
  );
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
  const { projects, creativeRequests, assets, refreshWorkspace } = useWorkspace();
  const { activeWorkspace } = useAuth();

  const [subTab, setSubTab] = useState<MyWorkSubTab>(initialSubTab);
  const [reviewProjectId, setReviewProjectId] = useState<string>(openProject || "__ALL__");
  const [reviewJobId, setReviewJobId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<ActiveWorkFilter>("all");
  const [allJobs, setAllJobs] = useState<any[]>([]);
  const [completedOpen, setCompletedOpen] = useState(false);

  const primaryTab: PrimaryWorkTab = mapInitialPrimaryTab(subTab);
  const activeDeskView: DeskSubView =
    subTab === "requests" || subTab === "review" || subTab === "projects"
      ? subTab
      : "overview";
  const canEdit = activeWorkspace?.role !== "viewer";

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (openProject) {
      setReviewProjectId(openProject);
      setSubTab("projects");
    }
  }, [openProject]);

  useEffect(() => {
    let active = true;
    const wsId = activeWorkspace?.id;
    if (!wsId) return;

    api.productionJobs
      .list(wsId)
      .then((res) => {
        if (!active) return;
        setAllJobs(res.jobs || []);
      })
      .catch(() => {
        if (!active) return;
        setAllJobs([]);
      });

    return () => {
      active = false;
    };
  }, [activeWorkspace?.id, creativeRequests.length, projects.length]);

  // Strict ownership: exclude release-owned jobs and Artist Presence Studio / evergreen duplicates.
  const nonReleaseJobs = useMemo(
    () => allJobs.filter((j: any) => isNonReleaseWorkJob(j)),
    [allJobs]
  );

  const nonReleaseProjects = useMemo(
    () => projects.filter((p: any) => !p.releaseId),
    [projects]
  );

  const nonReleaseRequests = useMemo(
    () =>
      creativeRequests.filter(
        (req: any) => !req.releaseId && !req.metadata?.evergreenEngine && !req.metadata?.contentStudio
      ),
    [creativeRequests]
  );

  const nonReleaseLibraryCount = useMemo(
    () => assets.filter((a: any) => isNonReleaseLibraryAsset(a)).length,
    [assets]
  );

  // Project linkage counts for standalone projects (real data only)
  const projectCounts = useMemo(() => {
    const reqCounts = new Map<string, number>();
    const assetCounts = new Map<string, number>();
    for (const req of nonReleaseRequests) {
      const pid = (req as any).projectId;
      if (pid) reqCounts.set(pid, (reqCounts.get(pid) || 0) + 1);
    }
    for (const asset of assets) {
      if (!isNonReleaseLibraryAsset(asset)) continue;
      if (asset.projectId) assetCounts.set(asset.projectId, (assetCounts.get(asset.projectId) || 0) + 1);
    }
    return { reqCounts, assetCounts };
  }, [nonReleaseRequests, assets]);

  // A. Needs Your Attention — strictly genuine studio decisions, deduplicated by job id
  const attentionItems = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{
      id: string;
      jobId: string;
      linkedRequestId?: string;
      linkedProjectId?: string;
      contextLabel?: string;
      stageLabel: string;
      tone: WorkLifecycleTone;
      title: string;
      detail: string;
      updatedAt?: string;
      actionText: string;
      onAction: () => void;
    }> = [];

    for (const job of nonReleaseJobs) {
      const status = String(job.status || "").toUpperCase();
      if (
        status !== "CLIENT_REVIEW" &&
        status !== "REVISION_REQUESTED" &&
        status !== "AWAITING_CLARIFICATION"
      ) {
        continue;
      }
      const key = `job:${job.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const proj = nonReleaseProjects.find((p) => p.id === job.projectId);
      const clarification = extractClarificationSnippet(job);
      const revisionNote = extractRevisionSnippet(job);

      const stageLabel =
        status === "AWAITING_CLARIFICATION"
          ? "Clarification needed"
          : status === "REVISION_REQUESTED"
          ? "Revision active"
          : "Proof awaiting approval";

      const tone: WorkLifecycleTone =
        status === "REVISION_REQUESTED" ? "red" : "amber";

      const detail =
        status === "AWAITING_CLARIFICATION"
          ? clarification || "The studio asked for clarification before continuing production."
          : status === "REVISION_REQUESTED"
          ? revisionNote || "Revision notes are active on this deliverable."
          : "The latest studio proof is ready for your review.";

      const actionText =
        status === "AWAITING_CLARIFICATION"
          ? "Answer question"
          : status === "REVISION_REQUESTED"
          ? "View revision"
          : "Review proof";

      items.push({
        id: key,
        jobId: job.id,
        linkedRequestId: job.requestId || job.creativeRequestId,
        linkedProjectId: job.projectId,
        contextLabel: proj?.title || job.projectTitle || undefined,
        stageLabel,
        tone,
        title: resolveJobDisplayTitle(job, creativeRequests, "Studio Deliverable"),
        detail,
        updatedAt: job.updatedAt || job.createdAt,
        actionText,
        onAction: () => {
          setReviewProjectId(job.projectId || "__ALL__");
          setReviewJobId(job.id);
          setSubTab("review");
        },
      });
    }

    return items.sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
  }, [nonReleaseJobs, nonReleaseProjects, creativeRequests]);

  const attentionRequestIds = useMemo(
    () => new Set(attentionItems.map((i) => i.linkedRequestId).filter(Boolean) as string[]),
    [attentionItems]
  );

  // B. Active Work — active non-release studio requests & standalone projects, deduped against Attention
  const activeWorkCards = useMemo(() => {
    const cards: Array<{
      id: string;
      kind: "Request" | "Project";
      title: string;
      status: string;
      stageIndex: number;
      totalSteps: number;
      stageLabel: string;
      tone: WorkLifecycleTone;
      description: string;
      metaSummary?: string;
      updatedAt?: string;
      actionText: string;
      onAction: () => void;
    }> = [];

    for (const req of creativeRequests) {
      const statusUpper = String(req.lifecycleStatus || req.status || "").toUpperCase();
      if (["DELIVERED", "COMPLETED", "CANCELLED"].includes(statusUpper)) continue;
      if (req.releaseId) continue;
      if ((req as any).metadata?.evergreenEngine) continue;
      if ((req as any).metadata?.contentStudio) continue;
      if (attentionRequestIds.has(req.id)) continue;

      const linkedJob = nonReleaseJobs.find(
        (j: any) => (j.requestId || j.creativeRequestId) === req.id
      );
      const effectiveStatus = linkedJob?.status || req.lifecycleStatus || req.status;
      if (["DELIVERED", "COMPLETED", "CANCELLED", "APPROVED"].includes(String(effectiveStatus || "").toUpperCase())) {
        continue;
      }
      const stage = computeWorkStage(effectiveStatus);
      const linkedProj = nonReleaseProjects.find((p) => p.id === (req as any).projectId);

      cards.push({
        id: `req:${req.id}`,
        kind: "Request",
        title: req.title || req.serviceName || "Studio Request",
        status: stage.statusLabel,
        stageIndex: stage.stepIndex,
        totalSteps: stage.totalSteps,
        stageLabel: stage.stageLabel,
        tone: stage.tone,
        description: (req as any).briefDetails?.trim() || "",
        metaSummary: linkedProj ? linkedProj.title : req.serviceName || undefined,
        updatedAt: linkedJob?.updatedAt || req.updatedAt || req.createdAt,
        actionText: linkedJob ? "View in studio" : "View request",
        onAction: () => {
          if (linkedJob) {
            setReviewProjectId(linkedJob.projectId || "__ALL__");
            setReviewJobId(linkedJob.id);
            setSubTab("review");
          } else {
            setSubTab("requests");
          }
        },
      });
    }

    for (const proj of projects) {
      if (proj.status === "completed") continue;
      if ((proj as any).releaseId) continue;

      const stage = computeWorkStage(proj.status || "IN_PROGRESS");
      const reqCount = projectCounts.reqCounts.get(proj.id) || 0;
      const assetCount = projectCounts.assetCounts.get(proj.id) || 0;
      const summaryParts: string[] = [];
      if (reqCount > 0) summaryParts.push(`${reqCount} request${reqCount === 1 ? "" : "s"}`);
      if (assetCount > 0) summaryParts.push(`${assetCount} file${assetCount === 1 ? "" : "s"}`);

      cards.push({
        id: `proj:${proj.id}`,
        kind: "Project",
        title: proj.title || "Project",
        status: formatStatusLabel(proj.status || "Active"),
        stageIndex: stage.stepIndex,
        totalSteps: stage.totalSteps,
        stageLabel: stage.stageLabel,
        tone: stage.tone,
        description: (proj as any).description?.trim() || "",
        metaSummary: summaryParts.length > 0 ? summaryParts.join(" · ") : undefined,
        updatedAt: (proj as any).updatedAt || (proj as any).createdAt,
        actionText: "Open project",
        onAction: () => {
          onOpenProject(proj.id);
          setSubTab("projects");
        },
      });
    }

    return cards.sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
  }, [creativeRequests, projects, attentionRequestIds, nonReleaseProjects, nonReleaseJobs, projectCounts, onOpenProject]);

  const activeRequestCount = useMemo(
    () => activeWorkCards.filter((c) => c.kind === "Request").length,
    [activeWorkCards]
  );
  const activeProjectCount = useMemo(
    () => activeWorkCards.filter((c) => c.kind === "Project").length,
    [activeWorkCards]
  );
  const visibleActiveCards = useMemo(() => {
    if (activeFilter === "requests") return activeWorkCards.filter((c) => c.kind === "Request");
    if (activeFilter === "projects") return activeWorkCards.filter((c) => c.kind === "Project");
    return activeWorkCards;
  }, [activeWorkCards, activeFilter]);

  const openRequestsTotal = useMemo(
    () =>
      nonReleaseRequests.filter(
        (r: any) => !["DELIVERED", "COMPLETED", "CANCELLED"].includes(String(r.lifecycleStatus || r.status || "").toUpperCase())
      ).length,
    [nonReleaseRequests]
  );

  // C. Completed Work — collapsed by default, non-release only, deduped
  const completedWorkItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "Request" | "Project" | "Deliverable";
      title: string;
      status: string;
      updatedAt?: string;
      actionText: string;
      onAction: () => void;
    }> = [];
    const seenRequestIds = new Set<string>();

    for (const req of creativeRequests) {
      const statusUpper = String(req.lifecycleStatus || req.status || "").toUpperCase();
      if (!["DELIVERED", "COMPLETED"].includes(statusUpper)) continue;
      if (req.releaseId) continue;
      if ((req as any).metadata?.evergreenEngine) continue;
      if ((req as any).metadata?.contentStudio) continue;
      seenRequestIds.add(req.id);
      items.push({
        id: `creq:${req.id}`,
        kind: "Request",
        title: req.title || req.serviceName || "Completed Request",
        status: formatStatusLabel(req.lifecycleStatus || req.status || "Completed"),
        updatedAt: req.updatedAt || req.createdAt,
        actionText: "View",
        onAction: () => setSubTab("requests"),
      });
    }

    for (const proj of projects) {
      if (proj.status !== "completed") continue;
      if ((proj as any).releaseId) continue;
      items.push({
        id: `cproj:${proj.id}`,
        kind: "Project",
        title: proj.title || "Completed Project",
        status: "Completed",
        updatedAt: (proj as any).updatedAt || (proj as any).createdAt,
        actionText: "Open",
        onAction: () => {
          onOpenProject(proj.id);
          setSubTab("projects");
        },
      });
    }

    for (const job of nonReleaseJobs) {
      const statusUpper = String(job.status || "").toUpperCase();
      if (statusUpper !== "APPROVED" && statusUpper !== "DELIVERED" && statusUpper !== "COMPLETED") {
        continue;
      }
      const linkedReqId = job.requestId || job.creativeRequestId;
      if (linkedReqId && seenRequestIds.has(linkedReqId)) continue;
      items.push({
        id: `cjob:${job.id}`,
        kind: "Deliverable",
        title: resolveJobDisplayTitle(job, creativeRequests, "Delivered Work"),
        status: formatStatusLabel(job.status),
        updatedAt: job.updatedAt || job.createdAt,
        actionText: "Library",
        onAction: () => setSubTab("library"),
      });
    }

    return items.sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
  }, [creativeRequests, projects, nonReleaseJobs, onOpenProject]);

  // Strictly 2 Primary Tabs: Work Desk & Library
  const primaryTabs: Array<{
    id: PrimaryWorkTab;
    label: string;
    count?: number;
  }> = [
    {
      id: "work-desk",
      label: "Work Desk",
      count: attentionItems.length + activeWorkCards.length,
    },
    {
      id: "library",
      label: "Library",
      count: nonReleaseLibraryCount,
    },
  ];

  // Integrated sub-views inside Work Desk (avoiding duplicate top-level sidebar tabs)
  const deskSections: Array<{
    id: DeskSubView;
    heading: string;
    count?: number;
  }> = [
    { id: "overview", heading: "Overview" },
    { id: "requests", heading: "Requests", count: openRequestsTotal },
    { id: "review", heading: "Approvals Room", count: attentionItems.length },
    { id: "projects", heading: "Projects", count: nonReleaseProjects.length },
  ];

  const selectedReviewProject =
    reviewProjectId === "__ALL__"
      ? null
      : nonReleaseProjects.find((p) => p.id === reviewProjectId) || null;

  const openNewRequest = () => {
    setSubTab("requests");
  };

  return (
    <div className="workspace-page space-y-6">
      {/* Primary Top Bar — strictly 2 primary destinations: Work Desk & Library */}
      <header className="space-y-4 border-b border-[var(--bento-border)]">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--bento-subtle)]">
              Artist Workspace · Studio Operations
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--bento-text)]">
              My Work
            </h1>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openNewRequest}
              className="bg-theme-accent inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 sm:px-4 py-2 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Request</span>
            </button>
          )}
        </div>

        <nav aria-label="My Work destinations" className="flex items-center gap-6 -mb-[1px]">
          {primaryTabs.map((tab) => {
            const active = primaryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  if (tab.id === "work-desk") {
                    setReviewJobId(null);
                    setSubTab("work-desk");
                  } else {
                    setSubTab("library");
                  }
                }}
                className={`relative inline-flex items-center gap-2 pb-3 min-h-[40px] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "text-[var(--bento-text)]"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === "number" && tab.count > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-[var(--bento-subtle)]">
                    {tab.count}
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent-color,var(--accent-signal,#FF1E1E))]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Integrated Work Desk Sub-View Switcher */}
      {primaryTab === "work-desk" && (
        <div
          role="tablist"
          aria-label="Work Desk views"
          className="flex flex-wrap items-center gap-1"
        >
          {deskSections.map((sec) => {
            const active = activeDeskView === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (sec.id !== "projects") onOpenProject(null);
                  if (sec.id !== "review") setReviewJobId(null);
                  setSubTab(sec.id === "overview" ? "work-desk" : sec.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 min-h-[36px] text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-[var(--bento-elevated)] text-[var(--bento-text)] border border-[var(--bento-border)]"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-transparent"
                }`}
              >
                <span>{sec.heading}</span>
                {typeof sec.count === "number" && sec.count > 0 && (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      sec.id === "review"
                        ? "text-amber-600 dark:text-amber-400 font-bold"
                        : "text-[var(--bento-subtle)]"
                    }`}
                  >
                    {sec.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* WORK DESK OVERVIEW                                                */}
      {/* ================================================================= */}
      {(subTab === "overview" || subTab === "work-desk") && (
        <div className="space-y-8">
          {/* Hairline 4-figure status strip (real counts only) */}
          <section
            aria-label="Work desk summary"
            className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--bento-border)] bg-[var(--bento-card)] rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)]"
          >
            {[
              {
                heading: "Needs attention",
                value: attentionItems.length,
                tone: attentionItems.length > 0 ? "text-amber-600 dark:text-amber-400" : "text-[var(--bento-text)]",
                onClick: () => setSubTab("review"),
              },
              {
                heading: "In progress",
                value: activeWorkCards.length,
                tone: "text-[var(--bento-text)]",
                onClick: () => setActiveFilter("all"),
              },
              {
                heading: "Open requests",
                value: openRequestsTotal,
                tone: "text-[var(--bento-text)]",
                onClick: () => setSubTab("requests"),
              },
              {
                heading: "Delivered",
                value: completedWorkItems.length,
                tone: "text-[var(--bento-text)]",
                onClick: () => setCompletedOpen(true),
              },
            ].map((stat, idx) => (
              <button
                key={stat.heading}
                type="button"
                onClick={stat.onClick}
                className={`px-4 sm:px-5 py-4 text-left hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer ${
                  idx % 2 === 1 ? "border-l border-[var(--bento-border)] sm:border-l-0" : ""
                }`}
              >
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                  {stat.heading}
                </p>
                <p className={`mt-1.5 font-mono text-2xl font-bold tabular-nums leading-none ${stat.tone}`}>
                  {stat.value}
                </p>
              </button>
            ))}
          </section>

          {/* A. Needs Your Attention */}
          <section aria-label="Needs Your Attention" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight text-[var(--bento-text)]">
                  Needs Your Attention
                </h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Studio proofs, active revisions, and brief clarifications waiting on you.
                </p>
              </div>
              {nonReleaseJobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setReviewJobId(null);
                    setSubTab("review");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                >
                  <span>Approvals Room</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {attentionItems.length > 0 ? (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] divide-y divide-[var(--bento-border)]">
                {attentionItems.map((item) => {
                  const dateLabel = formatShortDate(item.updatedAt);
                  return (
                    <div
                      key={item.id}
                      className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] uppercase tracking-[0.12em]">
                          <span className={`font-bold ${toneTextClass(item.tone)}`}>
                            {item.stageLabel}
                          </span>
                          {item.contextLabel && (
                            <>
                              <span className="text-[var(--bento-subtle)]">·</span>
                              <span className="text-[var(--bento-muted)] truncate max-w-[200px]">
                                {item.contextLabel}
                              </span>
                            </>
                          )}
                          {dateLabel && (
                            <>
                              <span className="text-[var(--bento-subtle)]">·</span>
                              <span className="text-[var(--bento-subtle)] tabular-nums">
                                {dateLabel}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[var(--bento-text)] truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--bento-muted)] line-clamp-2 max-w-2xl">
                          {item.detail}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={item.onAction}
                        className="bg-theme-accent inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                      >
                        <span>{item.actionText}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 sm:px-5 py-4 flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <p className="text-xs text-[var(--bento-muted)]">
                  All caught up — no studio proofs, revisions, or clarifications waiting on you.
                </p>
              </div>
            )}
          </section>

          {/* B. Active Work */}
          <section aria-label="Active Work" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight text-[var(--bento-text)]">
                  Active Work
                </h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Ongoing non-release Creative Dept requests and standalone projects.
                </p>
              </div>

              {activeRequestCount > 0 && activeProjectCount > 0 && (
                <div className="inline-flex items-center rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-0.5">
                  {(
                    [
                      { id: "all", text: `All (${activeWorkCards.length})` },
                      { id: "requests", text: `Requests (${activeRequestCount})` },
                      { id: "projects", text: `Projects (${activeProjectCount})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setActiveFilter(opt.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        activeFilter === opt.id
                          ? "bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                          : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {opt.text}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {visibleActiveCards.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {visibleActiveCards.map((card) => {
                  const dateLabel = formatShortDate(card.updatedAt);
                  return (
                    <article
                      key={card.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors min-w-0"
                    >
                      <div className="space-y-3 min-w-0">
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                          <span className="text-[var(--bento-subtle)]">
                            {card.kind}
                            {dateLabel ? ` · ${dateLabel}` : ""}
                          </span>
                          <span className={`font-bold truncate ${toneTextClass(card.tone)}`}>
                            {card.status}
                          </span>
                        </div>

                        <div className="space-y-1 min-w-0">
                          <h3 className="text-sm font-bold text-[var(--bento-text)] line-clamp-1">
                            {card.title}
                          </h3>
                          {card.metaSummary && (
                            <p className="text-[11px] text-[var(--bento-subtle)] truncate">
                              {card.metaSummary}
                            </p>
                          )}
                          {card.description && (
                            <p className="text-xs text-[var(--bento-muted)] line-clamp-2">
                              {card.description}
                            </p>
                          )}
                        </div>

                        {/* Honest 5-stage lifecycle progress bar */}
                        {card.stageIndex > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div
                              className="grid grid-cols-5 gap-1"
                              aria-label={`Stage ${card.stageIndex} of ${card.totalSteps}: ${card.stageLabel}`}
                            >
                              {[1, 2, 3, 4, 5].map((step) => (
                                <span
                                  key={step}
                                  className={`h-1 rounded-full ${
                                    step <= card.stageIndex
                                      ? toneBarClass(card.tone)
                                      : "bg-[var(--bento-border)]"
                                  }`}
                                />
                              ))}
                            </div>
                            <p className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                              Stage {card.stageIndex}/{card.totalSteps} · {card.stageLabel}
                            </p>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={card.onAction}
                        className="inline-flex items-center justify-between pt-3 border-t border-[var(--bento-border-subtle)] text-xs font-semibold text-[var(--bento-text)] hover:text-[var(--accent-signal,#FF1E1E)] cursor-pointer transition-colors"
                      >
                        <span>{card.actionText}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] px-6 py-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--bento-text)]">
                  No active non-release studio work
                </p>
                <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                  Submit a brief to the Creative Department whenever you need custom visuals, press materials, or standalone campaign work.
                </p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={openNewRequest}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] hover:border-[var(--accent-border)] bg-[var(--bento-elevated)] px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[var(--bento-text)] cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent-signal,#FF1E1E)]" />
                    <span>Start a request</span>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* C. Completed Work — collapsible secondary archive */}
          {completedWorkItems.length > 0 && (
            <section
              aria-label="Completed Work"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={completedOpen}
                onClick={() => setCompletedOpen((prev) => !prev)}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer"
              >
                <span className="text-xs font-semibold text-[var(--bento-text)]">
                  Completed Work{" "}
                  <span className="font-mono text-[var(--bento-subtle)] tabular-nums ml-1">
                    ({completedWorkItems.length})
                  </span>
                </span>
                {completedOpen ? (
                  <ChevronDown className="w-4 h-4 text-[var(--bento-subtle)] shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--bento-subtle)] shrink-0" />
                )}
              </button>

              {completedOpen && (
                <div className="border-t border-[var(--bento-border)] divide-y divide-[var(--bento-border)]">
                  {completedWorkItems.map((item) => {
                    const dateLabel = formatShortDate(item.updatedAt);
                    return (
                      <div
                        key={item.id}
                        className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--bento-text)] truncate">
                            {item.title}
                          </p>
                          <p className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                            {item.kind} · {item.status}
                            {dateLabel ? ` · ${dateLabel}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={item.onAction}
                          className="text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          {item.actionText}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Contextual workspace boundaries — keeps records single-source without duplication */}
          {onNavigateSection && (
            <section
              aria-label="Related workspaces"
              className="border-t border-[var(--bento-border)] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <button
                type="button"
                onClick={() => onNavigateSection("releases")}
                className="group flex items-start justify-between gap-3 text-left p-3 -m-3 rounded-lg hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                    Release-Owned Assets
                  </p>
                  <p className="text-sm font-semibold text-[var(--bento-text)]">
                    Manage covers, masters &amp; campaign kits in Releases
                  </p>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Release deliverables stay inside their Release Launch Room with activation protection.
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[var(--bento-subtle)] group-hover:text-[var(--bento-text)] shrink-0 mt-0.5 transition-colors" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("content-studio")}
                className="group flex items-start justify-between gap-3 text-left p-3 -m-3 rounded-lg hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                    Ongoing Presence
                  </p>
                  <p className="text-sm font-semibold text-[var(--bento-text)]">
                    Plan social content in Artist Presence Studio
                  </p>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Ongoing social drafts, My Content library, and manual posting history live in Presence Studio.
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[var(--bento-subtle)] group-hover:text-[var(--bento-text)] shrink-0 mt-0.5 transition-colors" />
              </button>
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* INTEGRATED SUB-VIEWS: REQUESTS / APPROVALS ROOM / PROJECTS / LIB  */}
      {/* ================================================================= */}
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
            <div className="space-y-4">
              {nonReleaseProjects.length > 0 || nonReleaseJobs.length > 0 ? (
                <>
                  {!canEdit && (
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2.5 text-xs text-[var(--bento-muted)]">
                      Read-only viewer access — you can inspect proofs and history, while approvals, revisions, and brief clarifications require editor or owner access.
                    </div>
                  )}
                  {nonReleaseProjects.length > 0 && (
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--bento-text)]">
                          Approvals Room
                        </p>
                        <p className="text-xs text-[var(--bento-muted)]">
                          Non-release studio proofs, brief clarifications, and deliverable approvals.
                        </p>
                      </div>
                      <select
                        aria-label="Filter approvals by project"
                        value={selectedReviewProject?.id || "__ALL__"}
                        onChange={(e) => {
                          setReviewProjectId(e.target.value);
                          setReviewJobId(null);
                        }}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 min-h-[38px] text-xs font-semibold text-[var(--bento-text)] cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
                      >
                        <option value="__ALL__">All Studio Deliverables</option>
                        {nonReleaseProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <ClientReviewRoom
                    projectId={selectedReviewProject?.id}
                    projectTitle={selectedReviewProject?.title || "Workspace Deliverables"}
                    nonReleaseOnly={true}
                    initialJobId={reviewJobId}
                    onNotify={onNotify}
                    onRefreshAssets={refreshWorkspace}
                  />
                </>
              ) : (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-10 text-center space-y-2.5">
                  <ShieldCheck className="w-7 h-7 mx-auto text-[var(--bento-subtle)]" />
                  <h3 className="text-sm font-bold text-[var(--bento-text)]">
                    Nothing Waiting for Approval
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] max-w-sm mx-auto">
                    Studio proofs for non-release work appear here when ready for your review.
                  </p>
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
              onNavigateSection={onNavigateSection}
              onOpenRequests={() => setSubTab("requests")}
            />
          )}
        </Suspense>
      )}
    </div>
  );
}
