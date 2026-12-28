import React, { useState, useEffect } from "react";
import {
  HardDrive,
  Search,
  Filter,
  Building2,
  Disc3,
  Layers,
  Sparkles,
  Users,
  Activity,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Eye,
  Stethoscope,
  X,
  Archive,
  Ban,
  Check,
  Briefcase,
  BrainCircuit,
  Radio,
  Crown,
  Palette,
} from "lucide-react";
import { api } from "../../services/api";
import { IdentityType, SystemAdminRole } from "../../types";
import { SkeletonLine, SkeletonRect } from "../skeletons/ModuleSkeletons";
import { AdminArtistDnaPanel } from "./AdminArtistDnaPanel";

interface WorkspaceManagementTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats: () => void;
  initialSearch?: string | null;
  onClearInitialSearch?: () => void;
  initialWorkspaceId?: string | null;
  onClearInitialWorkspace?: () => void;
  onOpenArtworkStudio?: (wsId: string) => void;
  onOpenOpsWorkspace?: (wsId: string) => void;
  onOpenWorkspaceBilling?: (wsName: string) => void;
  onOpenUserAccount?: (email: string) => void;
  onOpenSupport?: (wsName: string) => void;
}

export const WorkspaceManagementTab: React.FC<WorkspaceManagementTabProps> = ({
  currentUserRole,
  onRefreshStats,
  initialSearch,
  onClearInitialSearch,
  initialWorkspaceId,
  onClearInitialWorkspace,
  onOpenArtworkStudio,
  onOpenOpsWorkspace,
  onOpenWorkspaceBilling,
  onOpenUserAccount,
  onOpenSupport,
}) => {
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearch || "");
  const [identityFilter, setIdentityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Inspector Modal State
  const [selectedWs, setSelectedWs] = useState<any | null>(null);
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectTab, setInspectTab] = useState<"overview" | "artist-dna" | "releases">("overview");

  // Release Blueprint Editor Modal State
  const [editingRelease, setEditingRelease] = useState<any | null>(null);
  const [bpSummary, setBpSummary] = useState("");
  const [bpPositioning, setBpPositioning] = useState("");
  const [bpAudience, setBpAudience] = useState("");
  const [bpHooks, setBpHooks] = useState("");
  const [bpNextAction, setBpNextAction] = useState("");
  const [savingBp, setSavingBp] = useState(false);

  // Diagnostic Modal State
  const [diagnosticReport, setDiagnosticReport] = useState<any | null>(null);
  const [diagnosticModalOpen, setDiagnosticModalOpen] = useState(false);
  const [diagnosticLoading, setDiagnosticLoading] = useState(false);

  // Status Change Modal State
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [targetWs, setTargetWs] = useState<any | null>(null);
  const [nextStatus, setNextStatus] = useState<"active" | "archived" | "suspended">("active");
  const [statusReason, setStatusReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // Membership Override Modal State
  const [membershipModalOpen, setMembershipModalOpen] = useState(false);
  const [overrideTier, setOverrideTier] = useState<"pro" | "premier" | "free">("pro");
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideExpiresAt, setOverrideExpiresAt] = useState("");
  const [membershipLoading, setMembershipLoading] = useState(false);

  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Creative Identity Governance Pipeline state (compact inline Admin HQ overview)
  const [ciOverview, setCiOverview] = useState<{
    counts: {
      unassigned: number;
      draft_internal: number;
      internal_review: number;
      pending_artist_approval: number;
      changes_requested: number;
      approved: number;
      totalArtists: number;
    };
    items: Array<{
      workspaceId: string;
      workspaceName: string;
      artistName: string;
      primaryGenre: string;
      status: string;
      statusLabel: string;
      hasActiveApprovedVersion: boolean;
      activeVersionNumber: number | null;
      activeDirectionName: string | null;
      pendingVersionNumber: number | null;
      versionsCount: number;
      artistFeedback: string;
      pendingCorrectionsCount: number;
      updatedAt: string;
      hasInternalNotes?: boolean;
    }>;
  } | null>(null);
  const [ciStageFilter, setCiStageFilter] = useState<string>("attention");
  const [ciExpanded, setCiExpanded] = useState(false);

  const fetchCreativeIdentityOverview = async () => {
    try {
      const res = await api.admin.creativeIdentity.getOverview();
      if (res?.counts && Array.isArray(res.items)) {
        setCiOverview({ counts: res.counts, items: res.items });
      }
    } catch {
      // Non-blocking overview load
    }
  };

  const fetchWorkspaces = async (overrideSearch?: string) => {
    setLoading(true);
    try {
      const res = await api.admin.getWorkspaces({
        search: overrideSearch !== undefined ? overrideSearch : searchQuery,
        identityType: identityFilter,
        status: statusFilter,
      });
      if (res.workspaces) {
        setWorkspaces(res.workspaces);
      }
    } catch (err: any) {
      setNotification({ type: "error", message: err.message || "Failed to load workspaces" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialSearch) {
      setSearchQuery(initialSearch);
      void fetchWorkspaces(initialSearch);
      onClearInitialSearch?.();
    }
  }, [initialSearch]);

  useEffect(() => {
    if (initialWorkspaceId) {
      void handleInspectWorkspace({ id: initialWorkspaceId });
      onClearInitialWorkspace?.();
    }
  }, [initialWorkspaceId]);

  useEffect(() => {
    void fetchWorkspaces();
    void fetchCreativeIdentityOverview();
  }, [identityFilter, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchWorkspaces();
  };

  const handleInspectWorkspace = async (
    ws: any,
    initialTab: "overview" | "artist-dna" | "releases" = "overview"
  ) => {
    setInspectTab(initialTab);
    setInspectLoading(true);
    setInspectModalOpen(true);
    try {
      const res = await api.admin.getWorkspace(ws.id);
      if (res.workspace) {
        setSelectedWs(res.workspace);
      } else {
        setSelectedWs({ workspace: ws, counts: {} });
      }
    } catch (err: any) {
      setSelectedWs({ workspace: ws, counts: {} });
    } finally {
      setInspectLoading(false);
    }
  };

  const openBlueprintEditor = (rel: any) => {
    setEditingRelease(rel);
    setBpSummary(rel.releaseBlueprint?.summary || "");
    setBpPositioning(rel.releaseBlueprint?.positioning || "");
    setBpAudience(rel.releaseBlueprint?.targetAudience || "");
    setBpHooks((rel.releaseBlueprint?.hooks || []).join("\n"));
    setBpNextAction(rel.releaseBlueprint?.recommendedNextAction || "");
  };

  const handleSaveBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRelease) return;
    setSavingBp(true);
    try {
      await api.admin.updateReleaseBlueprint(editingRelease.id, {
        summary: bpSummary.trim(),
        positioning: bpPositioning.trim(),
        targetAudience: bpAudience.trim(),
        hooks: bpHooks.split("\n").map((h) => h.trim()).filter(Boolean),
        recommendedNextAction: bpNextAction.trim(),
      });
      setNotification({
        type: "success",
        message: `Updated Release Blueprint for "${editingRelease.title}".`,
      });
      setEditingRelease(null);
      if (selectedWs?.workspace?.id) {
        const refreshed = await api.admin.getWorkspace(selectedWs.workspace.id);
        if (refreshed.workspace) setSelectedWs(refreshed.workspace);
      }
    } catch (err: any) {
      setNotification({ type: "error", message: err?.message || "Failed to update release blueprint" });
    } finally {
      setSavingBp(false);
    }
  };

  const handleRunDiagnostic = async (wsId: string) => {
    setDiagnosticLoading(true);
    setDiagnosticModalOpen(true);
    try {
      const res = await api.admin.runWorkspaceDiagnostic(wsId);
      if (res.report) {
        setDiagnosticReport(res.report);
      }
    } catch (err: any) {
      setNotification({ type: "error", message: err.message || "Failed to run workspace diagnostic" });
    } finally {
      setDiagnosticLoading(false);
    }
  };

  const handleOpenStatusModal = (ws: any, status: "active" | "archived" | "suspended") => {
    setTargetWs(ws);
    setNextStatus(status);
    setStatusReason("");
    setStatusModalOpen(true);
  };

  const handleConfirmStatusChange = async () => {
    if (!targetWs) return;
    setActionLoading(true);
    try {
      const res = await api.admin.updateWorkspaceStatus(targetWs.id, nextStatus, statusReason);
      if (res.success) {
        setNotification({
          type: "success",
          message: `Workspace "${targetWs.name}" status updated to ${nextStatus}`,
        });
        setStatusModalOpen(false);
        fetchWorkspaces();
        onRefreshStats();
      }
    } catch (err: any) {
      setNotification({ type: "error", message: err.message || "Failed to update workspace status" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenMembershipModal = (ws: any) => {
    setTargetWs(ws);
    const current = ws.settings?.membershipTier;
    setOverrideTier(current === "pro" ? "premier" : current === "premier" ? "pro" : "pro");
    setOverrideReason("");
    setOverrideExpiresAt("");
    setMembershipModalOpen(true);
  };

  const handleConfirmMembershipOverride = async () => {
    if (!targetWs) return;
    if (overrideReason.trim().length < 5) {
      setNotification({
        type: "error",
        message: "Audit rationale (minimum 5 characters) is required for membership overrides.",
      });
      return;
    }
    setMembershipLoading(true);
    try {
      await api.billing.adminSetWorkspaceMembership(targetWs.id, {
        tier: overrideTier,
        reason: overrideReason.trim(),
        expiresAt:
          overrideTier !== "free" && overrideExpiresAt
            ? new Date(overrideExpiresAt).toISOString()
            : undefined,
      });
      setNotification({
        type: "success",
        message:
          overrideTier === "free"
            ? `Manual membership override cleared for "${targetWs.name}" with audit log.`
            : `Workspace "${targetWs.name}" membership updated to ${overrideTier.toUpperCase()} with audit log.`,
      });
      setMembershipModalOpen(false);
      fetchWorkspaces();
      onRefreshStats();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to update workspace membership",
      });
    } finally {
      setMembershipLoading(false);
    }
  };

  const getIdentityBadge = (type?: IdentityType) => {
    switch (type) {
      case "brand":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">HISTORICAL BRAND</span>;
      case "artist":
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-red-500/15 text-[var(--accent-pill-text)] border border-red-500/30">ARTIST OS</span>;
    }
  };

  const canModifyWorkspaces = currentUserRole === "super_admin" || currentUserRole === "admin";

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between border ${
            notification.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-rose-500/10 border-rose-500/30 text-rose-400"
          }`}
        >
          <span>{notification.message}</span>
          <button onClick={() => setNotification(null)} className="p-1 hover:opacity-70 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-['Space_Grotesk'] text-[var(--bento-text)] flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[var(--accent-pill-text)]" />
            Workspace &amp; Release Management
          </h2>
          <p className="text-xs text-[var(--bento-muted)] mt-0.5">
            Monitor artist workspaces, edit release blueprints, inspect asset integrity, and run operational interventions
          </p>
        </div>

        {/* Search & Filter Controls */}
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--bento-muted)]" />
            <input
              type="text"
              placeholder="Search workspace name, slug, ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-muted)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <select
            value={identityFilter}
            onChange={(e) => setIdentityFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
          >
            <option value="all">All Workspaces</option>
            <option value="artist">Artist Workspace</option>
            <option value="brand">Historical Brand (Legacy)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="suspended">Suspended</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            className="px-3.5 py-1.5 rounded-lg bg-theme-accent hover:opacity-95 text-white text-xs font-semibold flex items-center gap-1.5 transition-opacity disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Filter
          </button>
        </form>
      </div>

      {/* Creative Identity Pipeline Overview (compact inline governance queue) */}
      {ciOverview && (
        <section className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--bento-border)]">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <span className="text-xs font-bold text-[var(--bento-text)]">
                Creative Identity Pipeline
              </span>
              <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
                {ciOverview.counts.totalArtists} artists
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCiExpanded((v) => !v)}
              className="text-[11px] font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              {ciExpanded ? "Hide queue" : "Review queue"}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)]">
            {(
              [
                { key: "unassigned", label: "Not Started", count: ciOverview.counts.unassigned },
                { key: "draft_internal", label: "In Development", count: ciOverview.counts.draft_internal },
                { key: "internal_review", label: "Internal Review", count: ciOverview.counts.internal_review },
                {
                  key: "pending_artist_approval",
                  label: "Awaiting Approval",
                  count: ciOverview.counts.pending_artist_approval,
                },
                {
                  key: "changes_requested",
                  label: "Revision Requested",
                  count: ciOverview.counts.changes_requested,
                },
                { key: "approved", label: "Approved", count: ciOverview.counts.approved },
              ] as const
            ).map((stage) => {
              const isSelected = ciExpanded && ciStageFilter === stage.key;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => {
                    setCiStageFilter(stage.key);
                    setCiExpanded(true);
                  }}
                  className={`px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent-light)]/60"
                      : "hover:bg-[var(--bento-elevated)]/40"
                  }`}
                >
                  <div className="text-base font-bold font-mono tabular-nums text-[var(--bento-text)]">
                    {stage.count}
                  </div>
                  <div className="text-[10px] text-[var(--bento-muted)]">{stage.label}</div>
                </button>
              );
            })}
          </div>

          {ciExpanded && (
            <div className="border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[var(--bento-bg)]/50 border-b border-[var(--bento-border)]/70">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {[
                    { key: "attention", label: "Needs Action" },
                    { key: "all", label: "All Artists" },
                    { key: "changes_requested", label: "Revision Requested" },
                    { key: "internal_review", label: "Internal Review" },
                    { key: "pending_artist_approval", label: "Awaiting Approval" },
                    { key: "draft_internal", label: "In Development" },
                    { key: "unassigned", label: "Not Started" },
                    { key: "approved", label: "Approved" },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setCiStageFilter(f.key)}
                      className={`px-2 py-0.5 text-[10px] font-semibold border-b-2 transition-colors cursor-pointer ${
                        ciStageFilter === f.key
                          ? "border-[var(--accent-color)] text-[var(--bento-text)]"
                          : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[var(--bento-border)] max-h-60 overflow-y-auto">
                {ciOverview.items
                  .filter((item) => {
                    if (ciStageFilter === "all") return true;
                    if (ciStageFilter === "attention") {
                      return item.status !== "approved";
                    }
                    return item.status === ciStageFilter;
                  })
                  .slice(0, 20)
                  .map((item) => (
                    <div
                      key={item.workspaceId}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[var(--bento-elevated)]/30"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--bento-text)] truncate">
                          {item.artistName}
                          {item.primaryGenre ? (
                            <span className="ml-2 font-normal text-[11px] text-[var(--bento-muted)]">
                              {item.primaryGenre}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                          {item.statusLabel}
                          {item.activeVersionNumber
                            ? ` · Active v${item.activeVersionNumber}`
                            : ""}
                          {item.pendingVersionNumber &&
                          item.status === "pending_artist_approval"
                            ? ` · Proposal v${item.pendingVersionNumber}`
                            : ""}
                          {item.pendingCorrectionsCount > 0
                            ? ` · ${item.pendingCorrectionsCount} correction req`
                            : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleInspectWorkspace(
                            { id: item.workspaceId, name: item.workspaceName },
                            "artist-dna"
                          )
                        }
                        className="px-2.5 py-1 border border-[var(--bento-border)] hover:border-[var(--accent-border)] text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer shrink-0"
                      >
                        Open Identity
                      </button>
                    </div>
                  ))}
                {ciOverview.items.filter((item) =>
                  ciStageFilter === "all"
                    ? true
                    : ciStageFilter === "attention"
                    ? item.status !== "approved"
                    : item.status === ciStageFilter
                ).length === 0 && (
                  <div className="px-4 py-5 text-center text-[11px] text-[var(--bento-muted)]">
                    No artists in this Creative Identity stage.
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Workspaces Table */}
      <div className="workspace-os-glass overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border/60 bg-muted/30 text-muted-foreground font-semibold">
                <th className="py-3 px-4">Workspace</th>
                <th className="py-3 px-4">Identity</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Assets & Releases</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 text-foreground">
              {loading ? (
                <>
                  {[0, 1, 2, 3, 4].map((row) => (
                    <tr key={row} aria-label="Loading workspace row">
                      <td className="py-3.5 px-4"><SkeletonLine width="w-40" height="h-4" /></td>
                      <td className="py-3.5 px-4"><SkeletonRect className="w-20 h-6 rounded-md" /></td>
                      <td className="py-3.5 px-4"><SkeletonLine width="w-32" height="h-3.5" /></td>
                      <td className="py-3.5 px-4"><SkeletonLine width="w-20" height="h-3.5" /></td>
                      <td className="py-3.5 px-4"><SkeletonRect className="w-16 h-6 rounded-md" /></td>
                      <td className="py-3.5 px-4 text-right"><SkeletonRect className="w-20 h-7 rounded-lg ml-auto" /></td>
                    </tr>
                  ))}
                </>
              ) : workspaces.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted-foreground">
                    No workspaces matching filter found.
                  </td>
                </tr>
              ) : (
                workspaces.map((ws) => (
                  <tr key={ws.id} className="hover:bg-accent/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] font-bold text-xs flex-shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-foreground">{ws.name}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">
                            /{ws.slug} • {ws.memberCount} member(s)
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">{getIdentityBadge(ws.identityType)}</td>

                    <td className="py-3 px-4">
                      <div className="text-foreground font-medium">{ws.ownerName}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{ws.ownerEmail}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <span className="px-1.5 py-0.5 rounded bg-accent/40 text-foreground">
                          {ws.releaseCount} rel
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-accent/40 text-foreground">
                          {ws.deliverableCount} studio
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-accent/40 text-foreground">
                          {ws.assetCount} assets
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      {ws.status === "suspended" ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                          SUSPENDED
                        </span>
                      ) : ws.status === "archived" ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          ARCHIVED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                          ACTIVE
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Run Health Diagnostic */}
                        <button
                          onClick={() => handleRunDiagnostic(ws.id)}
                          title="Run Health Diagnostic Check"
                          className="px-2.5 py-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-[11px] font-medium flex items-center gap-1 transition-colors"
                        >
                          <Stethoscope className="w-3 h-3" /> Diagnostic
                        </button>

                        {/* Inspect Workspace */}
                        <button
                          onClick={() => handleInspectWorkspace(ws)}
                          title="Inspect Workspace"
                          className="px-2.5 py-1 rounded-md border border-border/60 hover:bg-accent text-[11px] font-medium flex items-center gap-1 transition-colors"
                        >
                          <Eye className="w-3 h-3 text-muted-foreground" /> Inspect
                        </button>

                        {/* Status & Membership Controls */}
                        {canModifyWorkspaces && (
                          <>
                            <button
                              onClick={() => handleOpenMembershipModal(ws)}
                              title="Audited Membership Override"
                              className="px-2 py-1 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 text-[11px] font-medium flex items-center gap-1 transition-colors"
                            >
                              <Crown className="w-3 h-3" /> Plan
                            </button>
                            {ws.status === "active" ? (
                              <button
                                onClick={() => handleOpenStatusModal(ws, "suspended")}
                                title="Suspend Workspace"
                                className="px-2 py-1 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 text-[11px] font-medium transition-colors"
                              >
                                Suspend
                              </button>
                            ) : (
                              <button
                                onClick={() => handleOpenStatusModal(ws, "active")}
                                title="Reactivate Workspace"
                                className="px-2 py-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-[11px] font-medium transition-colors"
                              >
                                Activate
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* INSPECT WORKSPACE MODAL */}
      {inspectModalOpen && selectedWs && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="workspace-os-glass w-full max-w-3xl rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--bento-border)]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)] font-bold">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
                    {selectedWs.workspace?.name || "Workspace Details"}
                    {getIdentityBadge(selectedWs.workspace?.identityType)}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] font-mono">
                    ID: {selectedWs.workspace?.id} • Slug: /{selectedWs.workspace?.slug}
                    {selectedWs.owner?.email ? ` • Owner: ${selectedWs.owner.email}` : ""}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectModalOpen(false)}
                className="p-1.5 rounded-lg border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)] text-[var(--bento-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!inspectLoading && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--bento-border)] pb-3">
                {(
                  [
                    { id: "overview", label: "Overview & Roster" },
                    { id: "artist-dna", label: "Artist DNA" },
                    { id: "releases", label: `Releases (${selectedWs.releases?.length || 0})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      inspectTab === t.id
                        ? "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)]"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40 border border-transparent"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            {inspectLoading ? (
              <div className="py-8"><SkeletonLine width="w-full" height="h-16" /></div>
            ) : inspectTab === "artist-dna" ? (
              selectedWs.workspace?.identityType === "brand" ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-300">
                  Historical Brand workspace records are retired and read-only. Artist DNA applies strictly to active Artist workspaces.
                </div>
              ) : (
                <AdminArtistDnaPanel
                  workspaceId={selectedWs.workspace.id}
                  workspaceName={selectedWs.workspace.name}
                  artistDna={selectedWs.artistDNA || null}
                  canEdit={canModifyWorkspaces}
                  onUpdated={(updatedDna) => {
                    setSelectedWs((prev: any) => (prev ? { ...prev, artistDNA: updatedDna } : prev));
                    void fetchCreativeIdentityOverview();
                    onRefreshStats();
                  }}
                  onNotify={(message, type) => setNotification({ type: type || "success", message })}
                />
              )
            ) : inspectTab === "releases" ? (
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  Artist Releases ({selectedWs.releases?.length || 0})
                </h4>
                {!Array.isArray(selectedWs.releases) || selectedWs.releases.length === 0 ? (
                  <p className="text-xs text-[var(--bento-muted)] py-6 text-center rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/20">
                    No releases registered in this workspace yet.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {selectedWs.releases.map((rel: any) => (
                      <div
                        key={rel.id}
                        className="p-2.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--bento-text)] truncate block">{rel.title}</span>
                          <span className="text-[var(--bento-muted)] text-[11px]">
                            {rel.releaseType || "Single"} · {rel.releaseDate || "Date TBA"}
                            {rel.releaseBlueprint?.summary ? ` · Blueprint: ${rel.releaseBlueprint.summary.slice(0, 60)}` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canModifyWorkspaces && (
                            <button
                              type="button"
                              onClick={() => openBlueprintEditor(rel)}
                              className="px-2 py-0.5 rounded border border-[var(--bento-border)] hover:border-[var(--accent-border)] text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                            >
                              Edit Blueprint
                            </button>
                          )}
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--bento-elevated)] text-[var(--bento-text)] font-bold uppercase">
                            {rel.status || "planning"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Entity Counts Grid */}
                {selectedWs.counts && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs text-center tabular-nums">
                    <div className="p-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30">
                      <span className="text-[var(--bento-muted)] block text-[10px]">Members</span>
                      <span className="font-mono text-base font-bold text-[var(--bento-text)]">
                        {selectedWs.counts.members || 0}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30">
                      <span className="text-[var(--bento-muted)] block text-[10px]">Releases</span>
                      <span className="font-mono text-base font-bold text-[var(--bento-text)]">
                        {selectedWs.counts.releases || 0}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30">
                      <span className="text-[var(--bento-muted)] block text-[10px]">Deliverables</span>
                      <span className="font-mono text-base font-bold text-[var(--bento-text)]">
                        {selectedWs.counts.deliverables || 0}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30">
                      <span className="text-[var(--bento-muted)] block text-[10px]">Approvals</span>
                      <span className="font-mono text-base font-bold text-amber-400">
                        {selectedWs.counts.approvalRequests || 0}
                      </span>
                    </div>
                  </div>
                )}

                {/* Cross-Module Artist Activity Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 px-3 py-2">
                    <div className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Releases</div>
                    <div className="font-bold text-[var(--bento-text)] tabular-nums">
                      {(selectedWs.releases || []).length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 px-3 py-2">
                    <div className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Identity Status</div>
                    <div className="font-bold text-[var(--bento-text)] truncate">
                      {String(selectedWs.artistDNA?.creativeIdentityStatus || "unassigned").replace(/_/g, " ")}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 px-3 py-2">
                    <div className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Requests</div>
                    <div className="font-bold text-[var(--bento-text)] tabular-nums">
                      {(selectedWs.requests || selectedWs.creativeRequests || []).length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)]/30 px-3 py-2">
                    <div className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Likeness Consent</div>
                    <div className="font-bold text-[var(--bento-text)]">
                      {selectedWs.artistDNA?.likenessConsentApproved ? "On File (DNA)" : "Not Granted"}
                    </div>
                  </div>
                </div>

                {/* Quick Consolidated Artist DNA Snapshot */}
                {selectedWs.workspace?.identityType !== "brand" && (
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] block">
                        Authoritative Artist DNA
                      </span>
                      <span className="text-[var(--bento-text)] font-semibold">
                        {selectedWs.artistDNA?.stageName || selectedWs.artistDNA?.artistName || selectedWs.workspace?.name}
                      </span>
                      {selectedWs.artistDNA?.genre && (
                        <span className="text-[var(--bento-muted)]"> · {selectedWs.artistDNA.genre}</span>
                      )}
                      {selectedWs.artistDNA?.careerStage && (
                        <span className="text-[var(--bento-muted)]"> · {selectedWs.artistDNA.careerStage}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectTab("artist-dna")}
                      className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] hover:border-[var(--accent-border)] text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                    >
                      {canModifyWorkspaces ? "Inspect / Edit DNA →" : "View Full DNA →"}
                    </button>
                  </div>
                )}

                {/* Artist Content Studio Access Status (canonical control lives in Artwork Studio) */}
                {selectedWs.workspace?.identityType !== "brand" && selectedWs.workspace?.id && (
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/25 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] block">
                        Artist Content Studio Access
                      </span>
                      <span className="text-[var(--bento-text)] font-semibold">
                        {selectedWs.workspace?.settings?.evergreenAccess?.engineApproved
                          ? "Enabled for this workspace"
                          : "Locked — Pending Admin Approval"}
                      </span>
                    </div>
                    {onOpenArtworkStudio && (
                      <button
                        type="button"
                        onClick={() => onOpenArtworkStudio(selectedWs.workspace.id)}
                        className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] hover:border-[var(--accent-border)] text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        Manage in Creative Identity →
                      </button>
                    )}
                  </div>
                )}

                {/* Owner & Team Roster */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Team Roster &amp; Members
                  </h4>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {(selectedWs.members || []).map((m: any) => (
                      <div
                        key={m.userId || m.id}
                        className="p-2.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[var(--bento-text)] font-mono">{m.userId}</span>
                          <span className="text-[var(--bento-muted)] ml-2 text-[11px]">Role: {m.role}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--bento-elevated)] text-[var(--bento-text)] font-bold">
                          {m.role?.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="pt-2 flex flex-wrap justify-between items-center gap-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInspectModalOpen(false);
                    handleRunDiagnostic(selectedWs.workspace.id);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Stethoscope className="w-3.5 h-3.5" /> Diagnostic Suite
                </button>
                {onOpenArtworkStudio && selectedWs.workspace?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectModalOpen(false);
                      onOpenArtworkStudio(selectedWs.workspace.id);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-theme-accent text-white text-xs font-semibold cursor-pointer"
                  >
                    Creative Identity →
                  </button>
                )}
                {onOpenOpsWorkspace && selectedWs.workspace?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectModalOpen(false);
                      onOpenOpsWorkspace(selectedWs.workspace.id);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 text-[var(--bento-text)] text-xs font-semibold cursor-pointer"
                  >
                    Ops Console →
                  </button>
                )}
                {onOpenWorkspaceBilling && selectedWs.workspace?.name && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectModalOpen(false);
                      onOpenWorkspaceBilling(selectedWs.workspace.name);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 text-[var(--bento-text)] text-xs font-semibold cursor-pointer"
                  >
                    Billing →
                  </button>
                )}
                {onOpenSupport && selectedWs.workspace?.name && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectModalOpen(false);
                      onOpenSupport(selectedWs.workspace.name);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 text-[var(--bento-text)] text-xs font-semibold cursor-pointer"
                  >
                    Support →
                  </button>
                )}
                {onOpenUserAccount && selectedWs.owner?.email && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectModalOpen(false);
                      onOpenUserAccount(selectedWs.owner.email);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 text-[var(--bento-text)] text-xs font-semibold cursor-pointer"
                  >
                    Owner Account →
                  </button>
                )}
              </div>

              <button
                onClick={() => setInspectModalOpen(false)}
                className="px-4 py-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN RELEASE BLUEPRINT EDITOR MODAL */}
      {editingRelease && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveBlueprint} className="workspace-os-glass w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Admin Release Blueprint Editor
                </p>
                <h3 className="text-sm font-bold text-[var(--bento-text)]">{editingRelease.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRelease(null)}
                className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">Summary</label>
                <textarea
                  rows={2}
                  value={bpSummary}
                  onChange={(e) => setBpSummary(e.target.value)}
                  className="w-full p-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">Positioning</label>
                <textarea
                  rows={2}
                  value={bpPositioning}
                  onChange={(e) => setBpPositioning(e.target.value)}
                  className="w-full p-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">Target Audience</label>
                <input
                  type="text"
                  value={bpAudience}
                  onChange={(e) => setBpAudience(e.target.value)}
                  className="w-full p-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">Campaign Hooks (one per line)</label>
                <textarea
                  rows={3}
                  value={bpHooks}
                  onChange={(e) => setBpHooks(e.target.value)}
                  className="w-full p-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">Recommended Next Action</label>
                <input
                  type="text"
                  value={bpNextAction}
                  onChange={(e) => setBpNextAction(e.target.value)}
                  className="w-full p-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRelease(null)}
                className="px-3.5 py-1.5 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBp}
                className="px-4 py-1.5 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingBp ? "Saving…" : "Save Blueprint"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DIAGNOSTIC REPORT MODAL */}
      {diagnosticModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-card border border-border/80 rounded-2xl p-6 space-y-6 max-h-[90vh] overflow-y-auto shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between pb-4 border-b border-border/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    Tenant Health Diagnostic
                    {diagnosticReport && (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          diagnosticReport.overallHealth === "healthy"
                            ? "bg-emerald-500/20 text-emerald-400"
                            : diagnosticReport.overallHealth === "warning"
                            ? "bg-amber-500/20 text-amber-400"
                            : "bg-rose-500/20 text-rose-400"
                        }`}
                      >
                        {(diagnosticReport.overallHealth || "HEALTHY").toUpperCase()}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-muted-foreground font-mono">
                    {diagnosticReport?.workspaceName} • Generated at{" "}
                    {diagnosticReport?.generatedAt ? new Date(diagnosticReport.generatedAt).toLocaleTimeString() : "..."}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDiagnosticModalOpen(false)}
                className="p-1.5 rounded-lg border border-border/60 hover:bg-accent text-muted-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {diagnosticLoading ? (
              <div className="py-16 text-center space-y-3">
                <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-500" />
                <div className="text-xs text-muted-foreground font-mono">
                  Inspecting owner integrity, storage pointers, and approval pipelines...
                </div>
              </div>
            ) : diagnosticReport ? (
              <div className="space-y-5">
                {/* Checks List */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Integrity Checks ({diagnosticReport.checks?.length || 0})
                  </h4>
                  {diagnosticReport.checks?.map((check: any) => (
                    <div
                      key={check.id}
                      className="p-3 rounded-xl border border-border/40 bg-accent/10 flex items-start gap-3 text-xs"
                    >
                      {check.status === "pass" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                      ) : check.status === "warning" ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400 mt-0.5 flex-shrink-0" />
                      )}
                      <div className="flex-1">
                        <div className="font-semibold text-foreground flex items-center justify-between">
                          <span>{check.title}</span>
                          <span className="text-[10px] font-mono text-muted-foreground uppercase font-bold">
                            {check.status}
                          </span>
                        </div>
                        <p className="text-muted-foreground text-[11px] mt-0.5">{check.details}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Recommendations */}
                {diagnosticReport.recommendations?.length > 0 && (
                  <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/10 space-y-1.5">
                    <h5 className="text-xs font-bold text-blue-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> Diagnostic Recommendations
                    </h5>
                    <ul className="text-xs text-muted-foreground space-y-1 pl-4 list-disc">
                      {diagnosticReport.recommendations.map((rec: string, i: number) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : null}

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setDiagnosticModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-border/60 bg-card hover:bg-accent text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHANGE STATUS MODAL */}
      {statusModalOpen && targetWs && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-card border border-border/80 rounded-2xl p-6 space-y-4 shadow-2xl animate-scaleUp">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Update Workspace Status
            </h3>

            <p className="text-xs text-muted-foreground">
              Changing status of <strong>{targetWs.name}</strong> to{" "}
              <span className="uppercase font-bold text-foreground">{nextStatus}</span>.
            </p>

            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                Reason / Administrative Notes
              </label>
              <textarea
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                rows={3}
                className="w-full p-2.5 rounded-xl border border-border/60 bg-card text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500"
                placeholder="e.g., Scheduled workspace archive upon project completion..."
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setStatusModalOpen(false)}
                disabled={actionLoading}
                className="px-3.5 py-1.5 rounded-xl border border-border/60 hover:bg-accent text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmStatusChange}
                disabled={actionLoading}
                className="px-4 py-1.5 rounded-xl bg-theme-accent hover:opacity-95 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "Confirm Update"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AUDITED MEMBERSHIP OVERRIDE MODAL */}
      {membershipModalOpen && targetWs && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-card border border-border/80 rounded-2xl p-6 space-y-4 shadow-2xl animate-scaleUp">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" />
              Audited Membership Override
            </h3>
            <p className="text-xs text-muted-foreground">
              Assign or revoke manual membership entitlement for <strong>{targetWs.name}</strong>.
              Every change is written to both billing and admin audit logs.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground block">
                Target Plan Tier
              </label>
              <select
                value={overrideTier}
                onChange={(e) => setOverrideTier(e.target.value as "pro" | "premier" | "free")}
                className="w-full p-2.5 rounded-xl border border-border/60 bg-card text-xs text-foreground"
              >
                <option value="pro">Artist Pro (Manual Override)</option>
                <option value="premier">Artist Premier (Manual Override)</option>
                <option value="free">Revoke Manual Override</option>
              </select>
            </div>
            {overrideTier !== "free" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground block">
                  Override Expiry (Optional)
                </label>
                <input
                  type="date"
                  value={overrideExpiresAt}
                  onChange={(e) => setOverrideExpiresAt(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-border/60 bg-card text-xs text-foreground"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground block">
                Required Audit Rationale <span className="text-rose-400">*</span>
              </label>
              <textarea
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                rows={3}
                placeholder="e.g., Partner studio pilot granted for 60 days..."
                className="w-full p-2.5 rounded-xl border border-border/60 bg-card text-xs text-foreground"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setMembershipModalOpen(false)}
                disabled={membershipLoading}
                className="px-3.5 py-1.5 rounded-xl border border-border/60 hover:bg-accent text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmMembershipOverride}
                disabled={membershipLoading || overrideReason.trim().length < 5}
                className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {membershipLoading ? "Applying..." : "Commit Override"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
