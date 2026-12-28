import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Disc3,
  ExternalLink,
  Megaphone,
  Music,
  RefreshCw,
  Search,
  X,
  Image as ImageIcon,
} from "lucide-react";
import { api } from "../../services/api";
import { SystemAdminRole } from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import {
  DISTRIBUTION_STATUS_OPTIONS,
  getDistributionStatusMeta,
  normalizeDistributionStatus,
} from "../../utils/releaseOperations";
import { CampaignPackageApprovalPanel } from "./CampaignPackageApprovalPanel";

type ReleaseRow = Awaited<ReturnType<typeof api.admin.getReleases>>["releases"][number];

interface ReleasesDistributionViewProps {
  mode: "release-registry" | "release-campaigns";
  currentUserRole: SystemAdminRole;
  initialSearch?: string | null;
  initialWorkspaceId?: string | null;
  onClearInitialFilters?: () => void;
  onOpenWorkspace: (wsName: string, wsId: string) => void;
  onOpenCampaigns: () => void;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
}

export const ReleasesDistributionView: React.FC<ReleasesDistributionViewProps> = ({
  mode,
  currentUserRole,
  initialSearch,
  initialWorkspaceId,
  onClearInitialFilters,
  onOpenWorkspace,
  onOpenCampaigns,
  onNotify,
}) => {
  const canEdit = hasFullAdminAccess(currentUserRole);

  const [releases, setReleases] = useState<ReleaseRow[]>([]);
  const [summary, setSummary] = useState({
    totalAll: 0,
    readyCount: 0,
    attentionCount: 0,
    liveCount: 0,
    activeCampaignsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(initialSearch || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [distFilter, setDistFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 25;

  const [selected, setSelected] = useState<ReleaseRow | null>(null);
  const [distStatusDraft, setDistStatusDraft] = useState("not_submitted");
  const [distNotesDraft, setDistNotesDraft] = useState("");
  const [smartLinkDraft, setSmartLinkDraft] = useState("");
  const [preSaveDraft, setPreSaveDraft] = useState("");
  const [savingDist, setSavingDist] = useState(false);

  const [bpSummary, setBpSummary] = useState("");
  const [bpPositioning, setBpPositioning] = useState("");
  const [bpAudience, setBpAudience] = useState("");
  const [bpHooks, setBpHooks] = useState("");
  const [bpNextAction, setBpNextAction] = useState("");
  const [savingBp, setSavingBp] = useState(false);

  useEffect(() => {
    setSearch(initialSearch || "");
    setPage(1);
  }, [initialSearch, initialWorkspaceId]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  const loadReleases = useCallback(async () => {
    if (mode !== "release-registry") return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.getReleases({
        search: search.trim() || undefined,
        status: statusFilter,
        distributionStatus: distFilter,
        workspaceId: initialWorkspaceId || undefined,
        page,
        pageSize,
      });
      setReleases(res.releases || []);
      setTotal(res.total ?? (res.releases || []).length);
      if (res.summary) setSummary(res.summary);
    } catch (err: any) {
      setError(err?.message || "Failed to load releases registry.");
    } finally {
      setLoading(false);
    }
  }, [mode, search, statusFilter, distFilter, initialWorkspaceId, page]);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const openInspector = (row: ReleaseRow) => {
    setSelected(row);
    setDistStatusDraft(normalizeDistributionStatus(row.distributionStatus));
    setDistNotesDraft(row.distributionNotes || "");
    setSmartLinkDraft(row.smartLinkUrl || "");
    setPreSaveDraft(row.preSaveUrl || "");
    setBpSummary(row.releaseBlueprint?.summary || "");
    setBpPositioning(row.releaseBlueprint?.positioning || "");
    setBpAudience(row.releaseBlueprint?.targetAudience || "");
    setBpHooks(Array.isArray(row.releaseBlueprint?.hooks) ? row.releaseBlueprint.hooks.join("\n") : "");
    setBpNextAction(row.releaseBlueprint?.recommendedNextAction || "");
  };

  const handleSaveDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !canEdit) return;
    setSavingDist(true);
    try {
      await api.production.campaigns.updateDistribution(selected.id, {
        distributionStatus: distStatusDraft as any,
        distributionNotes: distNotesDraft.trim(),
        smartLinkUrl: smartLinkDraft.trim(),
        preSaveUrl: preSaveDraft.trim(),
      });
      onNotify(`Distribution status updated for "${selected.title}".`, "success");
      await loadReleases();
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              distributionStatus: distStatusDraft,
              distributionNotes: distNotesDraft.trim(),
              smartLinkUrl: smartLinkDraft.trim(),
              preSaveUrl: preSaveDraft.trim(),
              hasMainReleaseLink: Boolean(smartLinkDraft.trim()),
            }
          : null
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not update distribution status.", "error");
    } finally {
      setSavingDist(false);
    }
  };

  const handleSaveBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !canEdit) return;
    setSavingBp(true);
    try {
      const updatedHooks = bpHooks
        .split("\n")
        .map((h) => h.trim())
        .filter(Boolean);
      const nextBlueprint = {
        summary: bpSummary.trim(),
        positioning: bpPositioning.trim(),
        targetAudience: bpAudience.trim(),
        hooks: updatedHooks,
        recommendedNextAction: bpNextAction.trim(),
      };
      await api.admin.updateReleaseBlueprint(selected.id, nextBlueprint);
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              releaseBlueprint: {
                ...(prev.releaseBlueprint || {}),
                ...nextBlueprint,
              },
            }
          : null
      );
      onNotify(`Release blueprint saved for "${selected.title}".`, "success");
      await loadReleases();
    } catch (err: any) {
      onNotify(err?.message || "Failed to update release blueprint.", "error");
    } finally {
      setSavingBp(false);
    }
  };

  if (mode === "release-campaigns") {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-3 text-xs text-[var(--bento-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>
            Release-specific rollout kits follow the sequential unlock rule: the next deliverable unlocks only after the current deliverable is marked posted and completion is validated.
          </span>
        </div>
        <CampaignPackageApprovalPanel onNotify={onNotify} />
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      {/* Compact real-count summary bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border border-[var(--bento-border)] rounded-xl bg-[var(--bento-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] overflow-hidden">
        {[
          { label: "Total Releases", value: summary.totalAll },
          { label: "Assets Ready", value: summary.readyCount },
          { label: "Needs Attention", value: summary.attentionCount, warn: summary.attentionCount > 0 },
          { label: "Verified Live", value: summary.liveCount },
          { label: "Active Campaigns", value: summary.activeCampaignsCount },
        ].map((item) => (
          <div key={item.label} className="px-4 py-3">
            <div className="text-[11px] text-[var(--bento-muted)]">{item.label}</div>
            <div
              className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${
                item.warn ? "text-amber-500" : "text-[var(--bento-text)]"
              }`}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filter & search bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[var(--bento-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search release, artist, workspace, or genre…"
              aria-label="Search releases"
              className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] pl-8 pr-3 py-2 text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-muted)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <select
            aria-label="Filter by release status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-2 text-xs text-[var(--bento-text)]"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="needs_assets">Missing Cover/Audio</option>
            <option value="archived">Archived</option>
          </select>

          <select
            aria-label="Filter by distribution status"
            value={distFilter}
            onChange={(e) => {
              setDistFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-2 text-xs text-[var(--bento-text)]"
          >
            <option value="all">All Distribution States</option>
            {DISTRIBUTION_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {(initialWorkspaceId || initialSearch) && onClearInitialFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
                onClearInitialFilters();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] font-medium text-[var(--accent-pill-text)] hover:border-[var(--accent-border)] cursor-pointer"
            >
              <span>{initialWorkspaceId ? "Workspace scoped" : `Filtered: ${initialSearch}`}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadReleases()}
          disabled={loading}
          className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Honest distribution adapter disclosure */}
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 text-[11px] text-[var(--bento-muted)] flex flex-wrap items-center justify-between gap-2">
        <span>
          Releases are verified manually against actual distributor confirmation. A release can only be marked <strong className="text-[var(--bento-text)]">Live</strong> once a valid Main Release Link is attached.
        </span>
        <button
          type="button"
          onClick={onOpenCampaigns}
          className="font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
        >
          Open Campaign Kits →
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Dense responsive registry table */}
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--bento-border)] text-[11px] font-medium text-[var(--bento-muted)]">
                <th className="py-2.5 px-4">Release</th>
                <th className="py-2.5 px-3">Artist / Workspace</th>
                <th className="py-2.5 px-3">Readiness</th>
                <th className="py-2.5 px-3">Distribution</th>
                <th className="py-2.5 px-3">Campaign</th>
                <th className="py-2.5 px-3 text-right">Release Date</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bento-border)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--bento-muted)]">
                    Loading release registry…
                  </td>
                </tr>
              ) : releases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center space-y-1">
                    <Disc3 className="w-5 h-5 mx-auto text-[var(--bento-subtle)]" />
                    <p className="text-xs text-[var(--bento-muted)]">
                      No releases matched the current filters.
                    </p>
                  </td>
                </tr>
              ) : (
                releases.map((row) => {
                  const distMeta = getDistributionStatusMeta(row.distributionStatus);
                  const distColor =
                    distMeta.tone === "success"
                      ? "text-emerald-400"
                      : distMeta.tone === "danger"
                      ? "text-red-400"
                      : distMeta.tone === "warning"
                      ? "text-amber-400"
                      : "text-[var(--bento-muted)]";

                  return (
                    <tr
                      key={row.id}
                      onClick={() => openInspector(row)}
                      className="hover:bg-[var(--bento-elevated)]/40 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {row.coverUrl ? (
                            <img
                              src={row.coverUrl}
                              alt={row.title}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded object-cover border border-[var(--bento-border)] shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded border border-[var(--bento-border)] bg-[var(--bento-elevated)] flex items-center justify-center shrink-0">
                              <Disc3 className="w-4 h-4 text-[var(--bento-subtle)]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--bento-text)] truncate">
                              {row.title}
                            </div>
                            <div className="text-[11px] text-[var(--bento-muted)] truncate">
                              {row.releaseType} · {row.status.replace(/_/g, " ")}
                              {row.archived ? " · archived" : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[var(--bento-text)] truncate">{row.artistName}</div>
                        <div className="text-[11px] text-[var(--bento-muted)] truncate">
                          {row.workspaceName}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-3 text-[11px] whitespace-nowrap">
                          <span className={row.hasCover ? "text-emerald-400 inline-flex items-center gap-1" : "text-amber-400 inline-flex items-center gap-1"}>
                            <ImageIcon className="w-3 h-3" />
                            {row.hasCover ? "Cover" : "No cover"}
                          </span>
                          <span className={row.hasAudio ? "text-emerald-400 inline-flex items-center gap-1" : "text-amber-400 inline-flex items-center gap-1"}>
                            <Music className="w-3 h-3" />
                            {row.hasAudio ? `${Math.max(1, row.trackCount)} audio` : "No audio"}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`text-[11px] font-medium whitespace-nowrap ${distColor}`}>
                          {distMeta.shortLabel}
                        </span>
                        {row.hasMainReleaseLink && (
                          <div className="text-[10px] text-[var(--bento-subtle)]">Link verified</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-[var(--bento-muted)] tabular-nums whitespace-nowrap">
                        {row.campaignActivated
                          ? `${row.campaignDeliverablesPosted}/${row.campaignDeliverablesTotal} posted`
                          : "Inactive"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] tabular-nums text-[var(--bento-muted)] whitespace-nowrap">
                        {row.releaseDate || "TBA"}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInspector(row);
                          }}
                          className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-2.5 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] text-[var(--bento-muted)]">
          <span className="font-mono tabular-nums">
            Showing {releases.length} of {total} releases
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="p-1.5 rounded border border-[var(--bento-border)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums px-1">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="p-1.5 rounded border border-[var(--bento-border)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Contextual Release Detail Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Release details for ${selected.title}`}
            className="w-full max-w-xl h-full bg-[var(--bento-card)] border-l border-[var(--bento-border)] overflow-y-auto flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 px-5 py-4 border-b border-[var(--bento-border)] bg-[var(--bento-card)] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--bento-muted)]">
                  {selected.artistName} · {selected.releaseType} · {selected.releaseDate || "Date TBA"}
                </div>
                <h2 className="text-base font-bold text-[var(--bento-text)] truncate mt-0.5">
                  {selected.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close release drawer"
                className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-6">
              {/* Quick cross-links & readiness */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className={selected.hasCover ? "text-emerald-400 inline-flex items-center gap-1" : "text-amber-400 inline-flex items-center gap-1"}>
                    {selected.hasCover ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                    {selected.hasCover ? "Cover attached" : "Cover missing"}
                  </span>
                  <span className={selected.hasAudio ? "text-emerald-400 inline-flex items-center gap-1" : "text-amber-400 inline-flex items-center gap-1"}>
                    {selected.hasAudio ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                    {selected.hasAudio ? `${Math.max(1, selected.trackCount)} master track(s)` : "Master audio missing"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(selected.workspaceName, selected.workspaceId)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Artist Workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      onOpenCampaigns();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    Campaign Kit
                  </button>
                </div>
              </div>

              {/* Distribution Operations Form */}
              <form onSubmit={handleSaveDistribution} className="space-y-3 pt-4 border-t border-[var(--bento-border)]">
                <h3 className="text-xs font-bold text-[var(--bento-text)]">Distribution Status</h3>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Update only after distributor or store confirmation. Marking Live requires a valid Main Release Link.
                </p>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">
                      Verified Status
                    </label>
                    <select
                      disabled={!canEdit}
                      value={distStatusDraft}
                      onChange={(e) => setDistStatusDraft(e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    >
                      {DISTRIBUTION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">
                      Main Release / Smart Link
                    </label>
                    <input
                      type="url"
                      disabled={!canEdit}
                      value={smartLinkDraft}
                      onChange={(e) => setSmartLinkDraft(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">
                      Pre-Save Link
                    </label>
                    <input
                      type="url"
                      disabled={!canEdit}
                      value={preSaveDraft}
                      onChange={(e) => setPreSaveDraft(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">
                      Distribution Notes
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={distNotesDraft}
                      onChange={(e) => setDistNotesDraft(e.target.value)}
                      placeholder="Distributor feedback, rejection reason, or delivery confirmation note…"
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                </div>
                {canEdit ? (
                  <button
                    type="submit"
                    disabled={savingDist}
                    className="px-4 py-2 rounded-lg bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingDist ? "Saving…" : "Save Distribution Status"}
                  </button>
                ) : (
                  <p className="text-[11px] text-[var(--bento-subtle)]">
                    Read-only for support accounts.
                  </p>
                )}
              </form>

              {/* Release Blueprint Form */}
              <form onSubmit={handleSaveBlueprint} className="space-y-3 pt-4 border-t border-[var(--bento-border)]">
                <h3 className="text-xs font-bold text-[var(--bento-text)]">Release Blueprint</h3>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">Summary</label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={bpSummary}
                      onChange={(e) => setBpSummary(e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">Positioning</label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={bpPositioning}
                      onChange={(e) => setBpPositioning(e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">Target Audience</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bpAudience}
                      onChange={(e) => setBpAudience(e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">
                      Campaign Hooks (one per line)
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={bpHooks}
                      onChange={(e) => setBpHooks(e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--bento-muted)] mb-1">
                      Recommended Next Action
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bpNextAction}
                      onChange={(e) => setBpNextAction(e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-50"
                    />
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="submit"
                    disabled={savingBp}
                    className="px-4 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                  >
                    {savingBp ? "Saving…" : "Save Blueprint"}
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
