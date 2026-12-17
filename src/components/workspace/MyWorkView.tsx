import React, { useEffect, useMemo, useState, Suspense } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import {
  RequestListSkeleton,
  ReviewRoomSkeleton,
  WorkspaceModuleSkeleton,
} from "../skeletons/ModuleSkeletons";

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
import {
  Send,
  ShieldCheck,
  FolderKanban,
  LibraryBig,
  Plus,
} from "lucide-react";

export type MyWorkSubTab = "requests" | "review" | "projects" | "library";

export function MyWorkView({
  initialSubTab = "requests",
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
  const [reviewProjectId, setReviewProjectId] = useState<string>(
    openProject || "__ALL__"
  );
  const [allJobs, setAllJobs] = useState<any[]>([]);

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
        if (active) setAllJobs(res.jobs || []);
      })
      .catch(() => {
        if (active) setAllJobs([]);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace?.id, creativeRequests.length, projects.length]);

  const awaitingReviewCount = useMemo(
    () =>
      allJobs.filter(
        (j) =>
          j.status === "CLIENT_REVIEW" ||
          j.status === "REVISION_REQUESTED" ||
          j.status === "AWAITING_CLARIFICATION"
      ).length,
    [allJobs]
  );

  const activeRequestsCount = useMemo(
    () =>
      creativeRequests.filter(
        (r) =>
          !["DELIVERED", "COMPLETED", "CANCELLED"].includes(
            String(r.lifecycleStatus || r.status || "").toUpperCase()
          )
      ).length,
    [creativeRequests]
  );

  const visibleLibraryCount = useMemo(
    () => assets.filter((a: any) => a.archived !== true && !a.supersededByAssetId).length,
    [assets]
  );

  const completedAndDeliveredCount = useMemo(
    () =>
      allJobs.filter((j) => j.status === "APPROVED" || j.status === "DELIVERED").length +
      projects.filter((p) => p.status === "completed").length,
    [allJobs, projects]
  );

  const inProgressCount = useMemo(
    () =>
      allJobs.filter((j) =>
        ["SUBMITTED", "TRIAGED", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_REVIEW"].includes(j.status)
      ).length || activeRequestsCount,
    [allJobs, activeRequestsCount]
  );

  const tabs: {
    id: MyWorkSubTab;
    label: string;
    count?: number;
    highlight?: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      id: "requests",
      label: "Requests",
      count: activeRequestsCount,
      icon: <Send className="w-3.5 h-3.5" />,
    },
    {
      id: "review",
      label: "Review & Approvals",
      count: awaitingReviewCount,
      highlight: awaitingReviewCount > 0,
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    {
      id: "projects",
      label: "Projects",
      count: projects.length,
      icon: <FolderKanban className="w-3.5 h-3.5" />,
    },
    {
      id: "library",
      label: "Library",
      count: visibleLibraryCount,
      icon: <LibraryBig className="w-3.5 h-3.5" />,
    },
  ];

  const selectedReviewProject =
    reviewProjectId === "__ALL__"
      ? null
      : projects.find((p) => p.id === reviewProjectId) || null;

  return (
    <div className="space-y-5">
      {/* Unified My Work Sub-Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {tabs.map((tab) => {
            const active = subTab === tab.id;
            const showCount = typeof tab.count === "number" && tab.count > 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`flex items-center justify-between sm:justify-start gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-theme-accent text-white"
                    : "bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] border border-[var(--bento-border)]"
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  {tab.icon}
                  <span className="sm:hidden">{tab.id === "review" ? "Approvals" : tab.label}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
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
          <span>In progress: {inProgressCount}</span>
          <span>·</span>
          <span className={awaitingReviewCount > 0 ? "text-amber-400 font-bold" : ""}>
            Awaiting action: {awaitingReviewCount}
          </span>
          <span>·</span>
          <span>Delivered: {completedAndDeliveredCount}</span>
        </div>
      </div>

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
                  Once KeedoHub Studio delivers proofs for an active creative request or project, you can review versions, leave feedback, and approve finals here.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSubTab("requests")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer"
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
          />
        )}

        {subTab === "library" && <LibraryView onNotify={onNotify} />}
      </Suspense>
    </div>
  );
}
