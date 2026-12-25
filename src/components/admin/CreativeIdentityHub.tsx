import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Loader2,
  Palette,
  RefreshCw,
  Search,
  Wand2,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import { api } from "../../services/api";
import { CreativeIdentityStatus, SystemAdminRole } from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import { AdminArtistDnaPanel } from "./AdminArtistDnaPanel";

interface CreativeIdentityOverviewItem {
  workspaceId: string;
  workspaceName: string;
  artistName: string;
  primaryGenre?: string;
  status: CreativeIdentityStatus;
  statusLabel: string;
  activeVersionNumber?: number;
  pendingVersionNumber?: number;
  pendingCorrectionsCount: number;
  updatedAt?: string;
}

interface CreativeIdentityOverview {
  counts: {
    totalArtists: number;
    unassigned: number;
    draft_internal: number;
    internal_review: number;
    pending_artist_approval: number;
    changes_requested: number;
    approved: number;
  };
  items: CreativeIdentityOverviewItem[];
}

interface CreativeIdentityHubProps {
  currentUserRole: SystemAdminRole;
  initialWorkspaceId?: string | null;
  onClearInitialWorkspace?: () => void;
  onOpenWorkspace?: (wsName: string, wsId: string) => void;
  onOpenArtworkStudio?: (wsId: string) => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
  onRefreshStats?: () => void;
}

const STAGE_FILTERS: Array<{ key: string; label: string }> = [
  { key: "attention", label: "Needs Action" },
  { key: "all", label: "All Artists" },
  { key: "changes_requested", label: "Revision Requested" },
  { key: "internal_review", label: "Internal Review" },
  { key: "pending_artist_approval", label: "Awaiting Approval" },
  { key: "draft_internal", label: "In Development" },
  { key: "unassigned", label: "Not Started" },
  { key: "approved", label: "Approved" },
];

const STATUS_BADGE_CLASS: Record<CreativeIdentityStatus, string> = {
  unassigned: "border-[var(--bento-border)] text-[var(--bento-muted)]",
  draft_internal: "border-sky-500/40 text-sky-300 bg-sky-500/10",
  internal_review: "border-indigo-500/40 text-indigo-300 bg-indigo-500/10",
  pending_artist_approval: "border-amber-500/40 text-amber-300 bg-amber-500/10",
  changes_requested: "border-rose-500/40 text-rose-300 bg-rose-500/10",
  approved: "border-emerald-500/40 text-emerald-300 bg-emerald-500/10",
  superseded: "border-[var(--bento-border)] text-[var(--bento-subtle)]",
};

export const CreativeIdentityHub: React.FC<CreativeIdentityHubProps> = ({
  currentUserRole,
  initialWorkspaceId,
  onClearInitialWorkspace,
  onOpenWorkspace,
  onOpenArtworkStudio,
  onNotify,
  onRefreshStats,
}) => {
  const canEdit = hasFullAdminAccess(currentUserRole);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<CreativeIdentityOverview | null>(null);
  const [stageFilter, setStageFilter] = useState<string>("attention");
  const [search, setSearch] = useState("");
  const [selectedWsId, setSelectedWsId] = useState<string>(initialWorkspaceId || "");
  const [selectedWsDetail, setSelectedWsDetail] = useState<{
    id: string;
    name: string;
    artistDna: Record<string, any> | null;
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.creativeIdentity.getOverview();
      setOverview(res as unknown as CreativeIdentityOverview);
    } catch (err: any) {
      setError(err?.message || "Could not load Creative Identity pipeline.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (initialWorkspaceId) {
      setSelectedWsId(initialWorkspaceId);
      setStageFilter("all");
      onClearInitialWorkspace?.();
    }
  }, [initialWorkspaceId, onClearInitialWorkspace]);

  const filteredItems = useMemo(() => {
    const items = overview?.items || [];
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (stageFilter === "attention" && item.status === "approved") return false;
      if (
        stageFilter !== "all" &&
        stageFilter !== "attention" &&
        item.status !== stageFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.artistName.toLowerCase().includes(q) ||
        item.workspaceName.toLowerCase().includes(q) ||
        (item.primaryGenre || "").toLowerCase().includes(q) ||
        item.statusLabel.toLowerCase().includes(q)
      );
    });
  }, [overview, stageFilter, search]);

  useEffect(() => {
    if (!selectedWsId && filteredItems.length > 0) {
      setSelectedWsId(filteredItems[0].workspaceId);
    }
  }, [filteredItems, selectedWsId]);

  const loadWorkspaceDetail = useCallback(async (wsId: string) => {
    if (!wsId) {
      setSelectedWsDetail(null);
      return;
    }
    setDetailLoading(true);
    try {
      const res = await api.admin.getWorkspace(wsId);
      const ws = (res as any)?.workspace || res;
      const dna =
        (res as any)?.artistDNA ||
        (res as any)?.artistDna ||
        ws?.artistDNA ||
        ws?.artistDna ||
        null;
      setSelectedWsDetail({
        id: ws?.id || wsId,
        name: ws?.name || "Artist Workspace",
        artistDna: dna,
      });
    } catch (err: any) {
      setSelectedWsDetail(null);
      onNotify?.(err?.message || "Could not load artist identity details.", "error");
    } finally {
      setDetailLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (selectedWsId) {
      void loadWorkspaceDetail(selectedWsId);
    }
  }, [selectedWsId, loadWorkspaceDetail]);

  const countForFilter = (key: string): number => {
    if (!overview) return 0;
    const c = overview.counts;
    switch (key) {
      case "all":
        return c.totalArtists;
      case "attention":
        return Math.max(0, c.totalArtists - c.approved);
      case "unassigned":
        return c.unassigned;
      case "draft_internal":
        return c.draft_internal;
      case "internal_review":
        return c.internal_review;
      case "pending_artist_approval":
        return c.pending_artist_approval;
      case "changes_requested":
        return c.changes_requested;
      case "approved":
        return c.approved;
      default:
        return 0;
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Stage Pipeline Bar (Compact Single Strip — Zero Stat Box Bloat) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Creative Identity pipeline stages"
        >
          {STAGE_FILTERS.map((f) => {
            const active = stageFilter === f.key;
            const count = countForFilter(f.key);
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStageFilter(f.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? "bg-theme-accent text-white font-bold"
                    : "border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40"
                }`}
              >
                <span>{f.label}</span>
                <span className={`font-mono text-[10px] tabular-nums ${active ? "text-white/85" : "text-[var(--bento-subtle)]"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            void loadOverview();
            if (selectedWsId) void loadWorkspaceDetail(selectedWsId);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Split-Pane Queue + Direct Inline Editor (No Modal Hunt) */}
      <div className="grid grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start">
        {/* Left: Searchable Artist Queue */}
        <aside className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden xl:sticky xl:top-4">
          <div className="p-3 border-b border-[var(--bento-border)]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--bento-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search artist or genre..."
                aria-label="Search Creative Identity queue"
                className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] pl-8 pr-3 py-1.5 text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-muted)] focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>
          </div>

          <div className="max-h-[60vh] xl:max-h-[calc(100vh-280px)] overflow-y-auto divide-y divide-[var(--bento-border)]">
            {loading ? (
              <div className="p-6 flex items-center justify-center gap-2 text-xs text-[var(--bento-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading artists...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--bento-muted)]">
                No artists match this filter.
              </div>
            ) : (
              filteredItems.map((item) => {
                const selected = item.workspaceId === selectedWsId;
                return (
                  <button
                    key={item.workspaceId}
                    type="button"
                    onClick={() => setSelectedWsId(item.workspaceId)}
                    className={`w-full px-3.5 py-3 text-left transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? "bg-[var(--accent-light)]/50 border-l-2 border-l-[var(--accent-color)]"
                        : "hover:bg-[var(--bento-elevated)]/40 border-l-2 border-l-transparent"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--bento-text)] truncate">
                        {item.artistName}
                      </span>
                      {item.pendingCorrectionsCount > 0 && (
                        <span className="text-[10px] font-mono font-bold text-amber-400 shrink-0 tabular-nums">
                          {item.pendingCorrectionsCount} req
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          STATUS_BADGE_CLASS[item.status] || STATUS_BADGE_CLASS.unassigned
                        }`}
                      >
                        {item.statusLabel}
                      </span>
                      {item.primaryGenre && (
                        <span className="text-[10px] text-[var(--bento-muted)] truncate">
                          {item.primaryGenre}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--bento-subtle)] tabular-nums">
                      {item.activeVersionNumber ? `Active v${item.activeVersionNumber}` : "No approved v"}
                      {item.pendingVersionNumber && item.status === "pending_artist_approval"
                        ? ` · Proposal v${item.pendingVersionNumber}`
                        : ""}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Direct Inline Creative Identity Studio */}
        <section className="min-w-0 space-y-4">
          {!selectedWsId ? (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-10 text-center space-y-2">
              <Palette className="w-7 h-7 text-[var(--bento-muted)] mx-auto" />
              <h2 className="text-sm font-bold text-[var(--bento-text)]">
                Select an artist to develop or review their Creative Identity
              </h2>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                Draft proposals, manage private direction notes, review artist revision requests, and publish approved versions with full version history.
              </p>
            </div>
          ) : detailLoading ? (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-10 flex items-center justify-center gap-2 text-xs text-[var(--bento-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading artist identity workspace...</span>
            </div>
          ) : selectedWsDetail ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                    Active Identity Workspace
                  </div>
                  <div className="text-sm font-bold text-[var(--bento-text)] truncate">
                    {selectedWsDetail.artistDna?.stageName ||
                      selectedWsDetail.artistDna?.artistName ||
                      selectedWsDetail.name}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenArtworkStudio && (
                    <button
                      type="button"
                      onClick={() => onOpenArtworkStudio(selectedWsDetail.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                      <span>Open Artwork Studio</span>
                    </button>
                  )}
                  {onOpenWorkspace && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenWorkspace(selectedWsDetail.name, selectedWsDetail.id)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Workspace</span>
                    </button>
                  )}
                </div>
              </div>

              <AdminArtistDnaPanel
                workspaceId={selectedWsDetail.id}
                workspaceName={selectedWsDetail.name}
                artistDna={selectedWsDetail.artistDna}
                canEdit={canEdit}
                onNotify={onNotify}
                onUpdated={(updatedDna) => {
                  setSelectedWsDetail((prev) =>
                    prev ? { ...prev, artistDna: updatedDna } : prev
                  );
                  void loadOverview();
                  onRefreshStats?.();
                }}
              />
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
};
