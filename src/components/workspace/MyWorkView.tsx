import React, { useEffect, useMemo, useState, Suspense } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { AttentionBeacon } from "./AttentionBeacon";
import {
  RequestListSkeleton,
  ReviewRoomSkeleton,
  WorkspaceModuleSkeleton,
} from "../skeletons/ModuleSkeletons";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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

function mapInitialPrimaryTab(tab: MyWorkSubTab): PrimaryWorkTab {
  return tab === "library" ? "library" : "work-desk";
}

function formatShortDate(raw?: string): string | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatStatusLabel(raw?: string): string {
  return String(raw || "Active")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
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
    projects,
    creativeRequests,
    refreshWorkspace,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();

  const [subTab, setSubTab] = useState<MyWorkSubTab>(initialSubTab);
  const [reviewProjectId, setReviewProjectId] = useState<string>(
    openProject || "__ALL__"
  );
  const [allJobs, setAllJobs] = useState<any[]>([]);
  const [completedOpen, setCompletedOpen] = useState(false);

  const primaryTab: PrimaryWorkTab = mapInitialPrimaryTab(subTab);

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

  // Strict ownership: exclude release-owned jobs/requests/projects and Content Studio review duplicates.
  // Release work belongs inside its Release workspace; permanent studio work belongs inside Artist Content Studio.
  const nonReleaseJobs = useMemo(
    () =>
      allJobs.filter(
        (j: any) =>
          !j.releaseId &&
          !j.metadata?.evergreenEngine &&
          !j.metadata?.contentStudio &&
          j.metadata?.source !== "release_campaign_kit"
      ),
    [allJobs]
  );

  // A. Needs Your Attention — strictly genuine studio decisions, deduplicated by id
  const attentionItems = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{
      id: string;
      linkedRequestId?: string;
      linkedProjectId?: string;
      tag: string;
      title: string;
      detail: string;
      updatedAt?: string;
      actionLabel: string;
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

      const tag =
        status === "AWAITING_CLARIFICATION"
          ? "Input Needed"
          : status === "REVISION_REQUESTED"
          ? "Revision Requested"
          : "Proof Awaiting Approval";

      items.push({
        id: key,
        linkedRequestId: job.requestId || job.creativeRequestId,
        linkedProjectId: job.projectId,
        tag,
        title: job.title || "Studio Deliverable",
        detail:
          status === "AWAITING_CLARIFICATION"
            ? "Studio asked for clarification before continuing production."
            : status === "REVISION_REQUESTED"
            ? "Revision notes are active on this deliverable."
            : "Review the latest proof in the Approvals Room.",
        updatedAt: job.updatedAt || job.createdAt,
        actionLabel: "Open Approvals Room",
        onAction: () => {
          setReviewProjectId(job.projectId || "__ALL__");
          setSubTab("review");
        },
      });
    }

    return items;
  }, [nonReleaseJobs]);

  const attentionRequestIds = useMemo(
    () => new Set(attentionItems.map((i) => i.linkedRequestId).filter(Boolean) as string[]),
    [attentionItems]
  );

  // B. Active Work — active non-release studio requests & non-release projects, deduped against Attention
  const activeWorkCards = useMemo(() => {
    const cards: Array<{
      id: string;
      kind: "Request" | "Project";
      title: string;
      status: string;
      description: string;
      updatedAt?: string;
      actionLabel: string;
      onAction: () => void;
    }> = [];

    for (const req of creativeRequests) {
      const statusUpper = String(req.lifecycleStatus || req.status || "").toUpperCase();
      if (["DELIVERED", "COMPLETED", "CANCELLED"].includes(statusUpper)) continue;
      if (req.releaseId) continue;
      if ((req as any).metadata?.evergreenEngine) continue;
      if (attentionRequestIds.has(req.id)) continue;

      cards.push({
        id: `req:${req.id}`,
        kind: "Request",
        title: req.title || req.serviceName || "Studio Request",
        status: formatStatusLabel(req.lifecycleStatus || req.status || "Submitted"),
        description:
          (req as any).briefDetails?.trim() ||
          req.serviceName ||
          "Active studio request in progress.",
        updatedAt: req.updatedAt || req.createdAt,
        actionLabel: "View Request",
        onAction: () => setSubTab("requests"),
      });
    }

    for (const proj of projects) {
      if (proj.status === "completed") continue;
      if ((proj as any).releaseId) continue;

      cards.push({
        id: `proj:${proj.id}`,
        kind: "Project",
        title: proj.title || "Project",
        status: formatStatusLabel(proj.status || "Active"),
        description:
          (proj as any).description?.trim() ||
          (proj as any).serviceType ||
          "Active studio project.",
        updatedAt: (proj as any).updatedAt || (proj as any).createdAt,
        actionLabel: "Open Project",
        onAction: () => {
          onOpenProject(proj.id);
          setSubTab("projects");
        },
      });
    }

    return cards;
  }, [creativeRequests, projects, attentionRequestIds, onOpenProject]);

  // C. Completed Work — collapsed by default, non-release only, deduped
  const completedWorkItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "Request" | "Project" | "Deliverable";
      title: string;
      status: string;
      updatedAt?: string;
      actionLabel: string;
      onAction: () => void;
    }> = [];
    const seenRequestIds = new Set<string>();

    for (const req of creativeRequests) {
      const statusUpper = String(req.lifecycleStatus || req.status || "").toUpperCase();
      if (!["DELIVERED", "COMPLETED"].includes(statusUpper)) continue;
      if (req.releaseId) continue;
      if ((req as any).metadata?.evergreenEngine) continue;
      seenRequestIds.add(req.id);
      items.push({
        id: `creq:${req.id}`,
        kind: "Request",
        title: req.title || req.serviceName || "Completed Request",
        status: formatStatusLabel(req.lifecycleStatus || req.status || "Completed"),
        updatedAt: req.updatedAt || req.createdAt,
        actionLabel: "View",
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
        actionLabel: "Open",
        onAction: () => {
          onOpenProject(proj.id);
          setSubTab("projects");
        },
      });
    }

    for (const job of nonReleaseJobs) {
      const statusUpper = String(job.status || "").toUpperCase();
      if (statusUpper !== "APPROVED" && statusUpper !== "DELIVERED") continue;
      const linkedReqId = job.requestId || job.creativeRequestId;
      if (linkedReqId && seenRequestIds.has(linkedReqId)) continue;
      items.push({
        id: `cjob:${job.id}`,
        kind: "Deliverable",
        title: job.title || "Delivered Work",
        status: formatStatusLabel(job.status),
        updatedAt: job.updatedAt || job.createdAt,
        actionLabel: "Library",
        onAction: () => setSubTab("library"),
      });
    }

    return items;
  }, [creativeRequests, projects, nonReleaseJobs, onOpenProject]);

  const tabs: Array<{
    id: PrimaryWorkTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "work-desk",
      label: "Work Desk",
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
    },
    {
      id: "library",
      label: "Library",
      icon: <LibraryBig className="w-3.5 h-3.5" />,
    },
  ];

  const selectedReviewProject =
    reviewProjectId === "__ALL__"
      ? null
      : projects.find((p) => p.id === reviewProjectId) || null;

  const isSubView =
    subTab === "requests" || subTab === "review" || subTab === "projects";

  return (
    <div className="space-y-5">
      {/* Strictly 2 Primary Tabs: Work Desk & Library */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
        <div className="flex items-center gap-1.5">
          {tabs.map((tab) => {
            const active = primaryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 min-h-[40px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#FF1E1E] text-white"
                    : "bg-[#0B0B0B] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[#FF1E1E]/40 border border-[var(--bento-border)]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSubTab("requests")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[#0B0B0B] hover:border-[#FF1E1E]/50 px-3.5 py-2 min-h-[40px] text-xs font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap transition-colors"
        >
          <Plus className="w-3.5 h-3.5 text-[#FF1E1E]" />
          <span>New Studio Request</span>
        </button>
      </div>

      {/* Sub-view return breadcrumb */}
      {isSubView && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onOpenProject(null);
              setSubTab("work-desk");
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Work Desk</span>
          </button>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
            {subTab === "review"
              ? "Approvals Room"
              : subTab === "requests"
              ? "Studio Requests"
              : "Projects"}
          </span>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: WORK DESK                                                  */}
      {/* ================================================================= */}
      {(subTab === "overview" || subTab === "work-desk") && (
        <div className="workspace-page space-y-6">
          {/* A. Needs Your Attention — compact list, each item shown once */}
          <section aria-label="Needs Your Attention" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {attentionItems.length > 0 && (
                  <AttentionBeacon tone="amber" size="xs" />
                )}
                <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  Needs Your Attention
                </h2>
              </div>
              {nonReleaseJobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSubTab("review")}
                  className="text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  Approvals Room
                </button>
              )}
            </div>

            {attentionItems.length > 0 ? (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] divide-y divide-[var(--bento-border)]">
                {attentionItems.map((item) => {
                  const dateLabel = formatShortDate(item.updatedAt);
                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                          <span className="font-bold text-amber-400">{item.tag}</span>
                          {dateLabel && (
                            <>
                              <span className="text-[var(--bento-subtle)]">·</span>
                              <span className="text-[var(--bento-subtle)]">{dateLabel}</span>
                            </>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[var(--bento-text)] truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--bento-muted)] line-clamp-1">
                          {item.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={item.onAction}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:bg-red-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] px-4 py-4 flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <p className="text-xs text-[var(--bento-muted)]">
                  Nothing needs your decision right now. Studio proofs and clarification requests appear here when ready.
                </p>
              </div>
            )}
          </section>

          {/* B. Active Work — compact responsive grid */}
          <section aria-label="Active Work" className="space-y-3">
            <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
              Active Work
            </h2>

            {activeWorkCards.length > 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
                {activeWorkCards.map((card) => {
                  const dateLabel = formatShortDate(card.updatedAt);
                  return (
                    <article
                      key={card.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] p-3 sm:p-4 flex flex-col justify-between gap-3 sm:gap-4 hover:border-[#FF1E1E]/40 transition-colors min-w-0"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                          <span className="text-[var(--bento-subtle)]">{card.kind}</span>
                          <span className="font-bold text-[var(--bento-text)] truncate">
                            {card.status}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[var(--bento-text)] line-clamp-1">
                          {card.title}
                        </h3>
                        <p className="text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                          {card.description}
                        </p>
                        {dateLabel && (
                          <p className="font-mono text-[10px] text-[var(--bento-subtle)] pt-0.5">
                            Updated {dateLabel}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={card.onAction}
                        className="w-full inline-flex items-center justify-between rounded-lg border border-[var(--bento-border)] bg-[#0C0C0C] hover:border-[#FF1E1E]/50 px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors"
                      >
                        <span>{card.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[#0B0B0B] px-5 py-6 text-center space-y-1.5">
                <p className="text-xs font-bold text-[var(--bento-text)]">
                  No active non-release projects or studio requests
                </p>
                <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                  Release tasks remain inside their Release workspace. Start a studio request whenever you need custom work.
                </p>
              </div>
            )}
          </section>

          {/* C. Completed Work — compact collapsible secondary view */}
          {completedWorkItems.length > 0 && (
            <section
              aria-label="Completed Work"
              className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={completedOpen}
                onClick={() => setCompletedOpen((prev) => !prev)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[#0C0C0C] transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold text-[var(--bento-muted)]">
                  Completed Work ({completedWorkItems.length})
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
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--bento-text)] truncate">
                            {item.title}
                          </p>
                          <p className="font-mono text-[10px] text-[var(--bento-subtle)]">
                            {item.kind} · {item.status}
                            {dateLabel ? ` · ${dateLabel}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={item.onAction}
                          className="text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                        >
                          {item.actionLabel}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEWS: REQUESTS / APPROVALS ROOM / PROJECTS / LIBRARY         */}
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
              {projects.length > 0 || nonReleaseJobs.length > 0 ? (
                <>
                  {projects.length > 0 && (
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[var(--bento-text)]">
                          Approvals Room
                        </p>
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          Review studio proofs, respond to brief questions, and approve deliverables.
                        </p>
                      </div>
                      <select
                        value={selectedReviewProject?.id || "__ALL__"}
                        onChange={(e) => setReviewProjectId(e.target.value)}
                        className="rounded-lg border border-[var(--bento-border)] bg-[#0C0C0C] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer focus:outline-none focus:border-[#FF1E1E]"
                      >
                        <option value="__ALL__">All Studio Deliverables</option>
                        {projects.map((p) => (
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
                    onNotify={onNotify}
                    onRefreshAssets={refreshWorkspace}
                  />
                </>
              ) : (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] p-10 text-center space-y-3">
                  <ShieldCheck className="w-7 h-7 mx-auto text-[var(--bento-subtle)]" />
                  <h3 className="text-sm font-bold text-[var(--bento-text)]">
                    Nothing Waiting for Approval
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                    When KeedoHub Studio delivers proofs for review, you can inspect versions and approve them here.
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

          {subTab === "library" && <LibraryView onNotify={onNotify} />}
        </Suspense>
      )}
    </div>
  );
}
