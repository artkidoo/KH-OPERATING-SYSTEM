import React, { useState, useEffect } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
import { defaultProjectSections, WorkspaceIdentity } from "../../domain/workspace";
import { downloadBulkBundle } from "../../lib/exportEngine";
import { ClientReviewRoom } from "./ClientReviewRoom";
import {
  FolderKanban,
  Plus,
  ArrowLeft,
  Download,
  Share2,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  Send,
  MoreVertical,
  Layers,
  Sparkles,
  ExternalLink,
  ChevronRight,
  Upload,
  Disc3,
} from "lucide-react";
import { ProjectGridSkeleton, AssetGridSkeleton } from "../skeletons/ModuleSkeletons";

export function ProjectsView({
  openId,
  onOpen,
  onNotify,
  onNavigateSection,
}: {
  openId: string | null;
  onOpen: (id: string | null) => void;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const {
    projects,
    assets,
    creativeRequests,
    releases,
    createProject,
    createAsset,
    updateProject,
    setActiveReleaseId,
    setWorkspaceNavIntent,
    refreshWorkspace,
    isLoading = false,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();
  const { identity } = useMembership();

  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [activeSectionTab, setActiveSectionTab] = useState<string>("All");
  const [newAssetUrl, setNewAssetUrl] = useState("");
  const [newAssetName, setNewAssetName] = useState("");
  const [showAddAsset, setShowAddAsset] = useState(false);

  useEffect(() => {
    if (!showCreateModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowCreateModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCreateModal]);

  const openProject = projects.find((p) => p.id === openId) || null;

  // Project sections based on identity
  const sections = openProject?.sections && openProject.sections.length > 0
    ? openProject.sections
    : defaultProjectSections(identity as WorkspaceIdentity);

  const projectAssets = assets.filter((a) => a.projectId === openProject?.id);
  const projectRequests = creativeRequests.filter(
    (r) => r.projectId === openProject?.id
  );
  const projectRelease = releases.find((r) => r.projectId === openProject?.id);

  // Filter assets by section
  const displayedAssets = projectAssets.filter((a) => {
    if (activeSectionTab === "All") return true;
    const cat = (a.category || "").toLowerCase();
    const sec = activeSectionTab.toLowerCase();
    return cat.includes(sec) || sec.includes(cat) || a.tags?.includes(activeSectionTab);
  });

  const handleCreate = async () => {
    if (!newTitle.trim()) {
      onNotify("Please enter a project title.", "error");
      return;
    }
    try {
      const res = await createProject({
        title: newTitle.trim(),
        description: newDesc.trim() || undefined,
        status: "planning",
        priority: "high",
        sections: defaultProjectSections(identity as WorkspaceIdentity),
      } as never);
      setNewTitle("");
      setNewDesc("");
      setShowCreateModal(false);
      onNotify(`Project "${newTitle}" initialized.`, "success");
      onOpen((res as { id: string }).id);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to create project", "error");
    }
  };

  const handleExportProject = () => {
    if (!openProject) return;
    const items = projectAssets.map((a) => ({
      path: `${openProject.title}/${a.category || "General"}`,
      name: `${a.title || a.name || a.id}.png`,
      body: `Asset: ${a.title}\nURL: ${a.url}\nType: ${a.type}\nStatus: ${a.status}\nProject: ${openProject.title}`,
    }));

    if (items.length === 0) {
      items.push({
        path: `${openProject.title}/01-OVERVIEW`,
        name: "Project-Summary.txt",
        body: `PROJECT DOSSIER: ${openProject.title}\nStatus: ${openProject.status}\nSections: ${sections.join(", ")}\nWorkspace: ${activeWorkspace?.name || "Creative Workspace"}`,
      });
    }

    const res = downloadBulkBundle(openProject.title, items);
    onNotify(`Project exported: ${res.ok} assets bundled.`, "success");
  };

  const handleAddAssetSubmit = async () => {
    if (!newAssetName.trim() || !newAssetUrl.trim() || !openProject) {
      onNotify("Asset name and URL are required.", "error");
      return;
    }
    try {
      await createAsset({
        title: newAssetName.trim(),
        url: newAssetUrl.trim(),
        projectId: openProject.id,
        category: activeSectionTab !== "All" ? activeSectionTab.toLowerCase() : "artwork",
        type: "image",
        status: "approved",
        tags: [openProject.title, activeSectionTab],
      } as never);
      setNewAssetName("");
      setNewAssetUrl("");
      setShowAddAsset(false);
      onNotify("Asset added to project.", "success");
    } catch (e: unknown) {
      onNotify("Failed to add asset.", "error");
    }
  };

  const handleUpdateStatus = async (status: string) => {
    if (!openProject) return;
    try {
      await updateProject(openProject.id, { status } as never);
      onNotify(`Project status updated to ${status}.`, "success");
    } catch (e: unknown) {
      onNotify("Failed to update status.", "error");
    }
  };

  // Detailed Project View
  if (openProject) {
    return (
      <div className="workspace-page space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => onOpen(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to all projects
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportProject}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              Export Project
            </button>
          </div>
        </div>

        {/* Project Header Banner */}
        <div className="bento-card-highlight relative overflow-hidden p-4 sm:p-6 md:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold tracking-widest text-[var(--accent-pill-text)] uppercase">
                  {activeWorkspace?.name || "KeedoHub Workspace"}
                </span>
                <span className="text-[var(--bento-subtle)]">·</span>
                <select
                  value={openProject.status}
                  onChange={(e) => handleUpdateStatus(e.target.value)}
                  className="rounded-md bg-[var(--bento-card)] border border-[var(--bento-border)] px-2.5 py-0.5 text-[10px] font-mono font-bold text-amber-600 dark:text-amber-300 uppercase cursor-pointer focus:outline-none"
                >
                  <option value="planning">Draft / Planning</option>
                  <option value="in-progress">In Production</option>
                  <option value="review">In Review</option>
                  <option value="approved">Approved</option>
                  <option value="completed">Delivered</option>
                </select>
              </div>

              <h1 className="mt-2 text-2xl md:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
                {openProject.title}
              </h1>
              <p className="mt-1 text-sm text-[var(--bento-muted)] max-w-2xl">
                {openProject.description ||
                  "Primary container for all release information, creative assets, deliverables, and agency requests."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 text-center min-w-[90px]">
                <p className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase">Assets</p>
                <p className="text-lg font-bold text-[var(--bento-text)]">{projectAssets.length}</p>
              </div>
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 text-center min-w-[90px]">
                <p className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase">Requests</p>
                <p className="text-lg font-bold text-[var(--bento-text)]">{projectRequests.length}</p>
              </div>
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 text-center min-w-[100px]">
                <p className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase">
                  Release
                </p>
                {projectRelease ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveReleaseId(projectRelease.id);
                      setWorkspaceNavIntent({ releaseId: projectRelease.id });
                      onNavigateSection?.("releases");
                    }}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                  >
                    <Disc3 className="w-3 h-3" />
                    <span className="truncate max-w-[110px]">{projectRelease.title}</span>
                  </button>
                ) : (
                  <p className="text-xs font-semibold text-[var(--bento-muted)] mt-1">
                    Standalone
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section Pills */}
          <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-[var(--bento-border)] pt-4">
            <button
              onClick={() => setActiveSectionTab("All")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                activeSectionTab === "All"
                  ? "bg-theme-accent shadow-sm"
                  : "bg-[var(--bento-card)] text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)]"
              }`}
            >
              All Sections ({projectAssets.length})
            </button>
            <button
              onClick={() => setActiveSectionTab("Studio Work")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSectionTab === "Studio Work"
                  ? "bg-theme-accent shadow-sm"
                  : "bg-[var(--bento-card)] text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)]"
              }`}
            >
              <Sparkles className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              Studio Work & Review Room
            </button>
            {sections.map((sec) => {
              const active = activeSectionTab === sec;
              return (
                <button
                  key={sec}
                  onClick={() => setActiveSectionTab(sec)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? "bg-theme-accent shadow-sm"
                      : "bg-[var(--bento-card)] text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {sec}
                </button>
              );
            })}
          </div>
        </div>

        {/* Client Review Room for Studio Work */}
        {(activeSectionTab === "All" || activeSectionTab === "Studio Work") && (
          <ClientReviewRoom
            projectId={openProject.id}
            projectTitle={openProject.title}
            onNotify={onNotify}
            onRefreshAssets={refreshWorkspace}
          />
        )}

        {/* Section Files & Actions Area (hidden if user specifically filtered to Studio Work) */}
        {activeSectionTab !== "Studio Work" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />
              {activeSectionTab === "All" ? "Project Assets & Files" : activeSectionTab}
            </h3>
            <button
              onClick={() => setShowAddAsset(!showAddAsset)}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Asset
            </button>
          </div>

          {/* Quick Add Asset Form if toggled */}
          {showAddAsset && (
            <div className="bento-card p-4 space-y-3">
              <h4 className="text-xs font-bold text-[var(--bento-text)]">Add Asset to {openProject.title}</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  placeholder="Asset Title (e.g. Master Cover Artwork)"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
                <input
                  type="text"
                  value={newAssetUrl}
                  onChange={(e) => setNewAssetUrl(e.target.value)}
                  placeholder="Image URL or File Path"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowAddAsset(false)}
                  className="rounded-xl bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddAssetSubmit}
                  className="bg-theme-accent rounded-xl px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Save Asset
                </button>
              </div>
            </div>
          )}

          {/* Assets Grid */}
          {isLoading && displayedAssets.length === 0 ? (
            <AssetGridSkeleton count={4} />
          ) : displayedAssets.length > 0 ? (
            <div className="grid gap-2.5 sm:gap-4 grid-cols-2 sm:grid-cols-2 lg:grid-cols-4">
              {displayedAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="group bento-card overflow-hidden transition-all shadow-sm"
                >
                  <div className="aspect-square w-full bg-[var(--bento-elevated)] relative overflow-hidden flex items-center justify-center">
                    {asset.url ? (
                      <img
                        src={asset.url}
                        alt={asset.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-[var(--bento-subtle)]" />
                    )}
                    <span className="absolute top-2 left-2 rounded-md bg-black/70 backdrop-blur-md px-2 py-0.5 text-[9px] font-bold text-white uppercase">
                      {asset.category || "Asset"}
                    </span>
                  </div>
                  <div className="p-3">
                    <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">
                      {asset.title || asset.name}
                    </h4>
                    <p className="text-[10px] text-[var(--bento-subtle)] mt-0.5">{asset.status || "ready"}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-8 text-center space-y-2">
              <FolderKanban className="mx-auto w-8 h-8 text-[var(--bento-subtle)]" />
              <p className="text-sm font-semibold text-[var(--bento-text)]">
                No files in this section yet
              </p>
              <p className="text-xs text-[var(--bento-muted)] max-w-sm mx-auto">
                Commission creative assets through your Studio Requests or add finalized files here.
              </p>
            </div>
          )}
        </div>
        )}

        {/* Studio Creative Requests Linked to this Project */}
        <div className="space-y-4 pt-4 border-t border-[var(--bento-border)]">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <span>Studio Creative Requests ({projectRequests.length})</span>
            </h3>
            <span className="text-[11px] text-[var(--bento-subtle)] font-mono">
              Agency production lifecycle for this project
            </span>
          </div>

          {projectRequests.length > 0 ? (
            <div className="grid gap-2.5 sm:gap-3 grid-cols-2 lg:grid-cols-3">
              {projectRequests.map((req) => (
                <div
                  key={req.id}
                  className="bento-card p-3 sm:p-4 space-y-2.5 sm:space-y-3 shadow-xs transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2">
                    <span className="text-xs font-bold text-[var(--bento-text)] truncate">
                      {req.title || req.serviceName}
                    </span>
                    <span className="rounded-md px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)] w-fit shrink-0">
                      {req.lifecycleStatus || "SUBMITTED"}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-2">
                    {req.description || req.briefDetails || "Agency creative scope assigned."}
                  </p>
                  <div className="pt-2 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--bento-subtle)] font-mono">
                    <span className="truncate">{req.assignedStudio || "Creative"}</span>
                    <span>{req.deadline ? `Due ${req.deadline}` : "Priority"}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-5 text-center">
              <p className="text-xs text-[var(--bento-muted)]">
                No active studio requests for this project. Submit work through <span className="text-[var(--accent-pill-text)] font-semibold">Requests</span> to assign creative direction here.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // All Projects List View
  return (
    <div className="workspace-page space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
            Project-First Headquarters
          </span>
          <h1 className="text-2xl font-bold text-[var(--bento-text)] tracking-tight">Creative Projects</h1>
          <p className="text-xs text-[var(--bento-muted)] mt-0.5">
            Every release, visual identity, creative asset, and studio brief lives inside a project.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* Projects Grid */}
      {isLoading && projects.length === 0 ? (
        <ProjectGridSkeleton count={3} />
      ) : projects.length > 0 ? (
        <div className="grid gap-3 sm:gap-4 grid-cols-2 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((proj) => {
            const pAssets = assets.filter((a) => a.projectId === proj.id);
            const pReqs = creativeRequests.filter((r) => r.projectId === proj.id);
            const pRelease = releases.find((r) => r.projectId === proj.id);
            const heroAsset = pAssets[0];

            return (
              <div
                key={proj.id}
                onClick={() => onOpen(proj.id)}
                className="group bento-card transition-all duration-200 overflow-hidden cursor-pointer shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-28 sm:h-36 w-full bg-[var(--bento-elevated)] overflow-hidden flex items-center justify-center">
                    {heroAsset?.url ? (
                      <img
                        src={heroAsset.url}
                        alt={proj.title}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="text-center p-3 sm:p-4">
                        <FolderKanban className="mx-auto w-6 h-6 sm:w-8 sm:h-8 text-[var(--bento-subtle)] mb-1" />
                        <span className="text-[9px] sm:text-[10px] font-mono text-[var(--bento-muted)] uppercase">
                          Creative Project
                        </span>
                      </div>
                    )}
                    <span className="absolute top-2 left-2 sm:top-3 sm:left-3 rounded-md bg-black/75 backdrop-blur-md px-2 py-0.5 text-[8.5px] sm:text-[9px] font-mono font-bold text-amber-300 uppercase border border-white/15">
                      {proj.status || "Planning"}
                    </span>
                  </div>

                  <div className="p-3 sm:p-5">
                    <h3 className="text-xs sm:text-base font-bold text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors line-clamp-1 sm:line-clamp-none">
                      {proj.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-1 sm:line-clamp-2 mt-1">
                      {proj.description || "Active release & creative production workspace."}
                    </p>
                    {pRelease && (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-[var(--accent-pill-text)] truncate max-w-full">
                        <Disc3 className="w-3 h-3 shrink-0" />
                        <span className="truncate">Release: {pRelease.title}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-2.5 sm:p-5 pt-2 sm:pt-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[10px] sm:text-xs text-[var(--bento-subtle)] tabular-nums">
                  <div className="flex items-center gap-1.5 sm:gap-3 truncate">
                    <span>{pAssets.length} Assets</span>
                    <span>·</span>
                    <span>{pReqs.length} Reqs</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--bento-subtle)] group-hover:text-[var(--bento-text)] transition-colors shrink-0" />
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {!isLoading && projects.length === 0 && (
        <div className="bento-card p-12 text-center space-y-3">
          <FolderKanban className="mx-auto w-10 h-10 text-[var(--bento-subtle)]" />
          <h3 className="text-base font-bold text-[var(--bento-text)]">No projects created yet</h3>
          <p className="text-xs text-[var(--bento-muted)] max-w-sm mx-auto">
            Create your first project to organize release materials, creative packages, and agency deliverables.
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Initialize First Project
          </button>
        </div>
      )}

      {/* Create Project Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create New Project"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-[var(--bento-text)]">Create New Project</h3>
            <p className="text-xs text-[var(--bento-muted)]">
              Organize release artwork, master files, campaign briefs, and studio deliverables inside one focused project workspace.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Project Title <span className="text-[var(--accent-pill-text)]">*</span>
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. LIGHT — Single Rollout"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Project Brief / Description
                </label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Goals, creative direction, or release overview..."
                  rows={3}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--bento-border)]">
              <button
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl bg-[var(--bento-elevated)] px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                className="bg-theme-accent rounded-xl px-5 py-2 text-xs font-bold transition-colors cursor-pointer shadow-sm"
              >
                Create Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
