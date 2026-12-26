import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Palette,
  RefreshCw,
  Search,
  Wand2,
} from "lucide-react";
import { api } from "../../services/api";
import { SystemAdminRole } from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import { AdminArtistDnaPanel } from "./AdminArtistDnaPanel";

export interface CreativeIdentityHubProps {
  currentUserRole: SystemAdminRole;
  initialWorkspaceId?: string | null;
  onClearInitialWorkspace?: () => void;
  onOpenWorkspace: (wsName: string, wsId: string) => void;
  onOpenArtworkStudio: (wsId: string) => void;
  onNotify?: (message: string, type?: "success" | "error" | "info") => void;
  onRefreshStats?: () => void;
}

interface OverviewItem {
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
  brandBriefPendingReview?: boolean;
  brandBriefNote?: string;
  likenessConsentApproved?: boolean;
  hasPersonalBrand?: boolean;
}

interface OverviewCounts {
  unassigned: number;
  draft_internal: number;
  internal_review: number;
  pending_artist_approval: number;
  changes_requested: number;
  approved: number;
  totalArtists: number;
}

const STAGE_BADGE_CLASSES: Record<string, string> = {
  approved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  pending_artist_approval: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  changes_requested: "border-red-500/35 bg-red-500/10 text-red-300",
  internal_review: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  draft_internal: "border-white/15 bg-white/[0.05] text-white/75",
  unassigned: "border-white/10 bg-white/[0.03] text-white/50",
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
  const [counts, setCounts] = useState<OverviewCounts>({
    unassigned: 0,
    draft_internal: 0,
    internal_review: 0,
    pending_artist_approval: 0,
    changes_requested: 0,
    approved: 0,
    totalArtists: 0,
  });
  const [items, setItems] = useState<OverviewItem[]>([]);
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(
    initialWorkspaceId || null
  );
  const [selectedDna, setSelectedDna] = useState<Record<string, any> | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.admin.creativeIdentity.getOverview();
      if (res?.counts) setCounts(res.counts);
      if (Array.isArray(res?.items)) {
        setItems(res.items);
        setSelectedWorkspaceId((prev) => {
          if (initialWorkspaceId && res.items.some((i) => i.workspaceId === initialWorkspaceId)) {
            return initialWorkspaceId;
          }
          if (prev && res.items.some((i) => i.workspaceId === prev)) return prev;
          return res.items[0]?.workspaceId || null;
        });
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to load Creative Identity pipeline", "error");
    } finally {
      setLoading(false);
    }
  }, [initialWorkspaceId, onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (initialWorkspaceId) {
      setSelectedWorkspaceId(initialWorkspaceId);
      onClearInitialWorkspace?.();
    }
  }, [initialWorkspaceId, onClearInitialWorkspace]);

  useEffect(() => {
    if (!selectedWorkspaceId) {
      setSelectedDna(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    api.admin
      .getWorkspaceArtistDna(selectedWorkspaceId)
      .then((res) => {
        if (!cancelled) setSelectedDna(res?.artistDNA || null);
      })
      .catch(() => {
        if (!cancelled) setSelectedDna(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedWorkspaceId]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (stageFilter === "attention") {
        if (
          item.status !== "changes_requested" &&
          item.status !== "internal_review" &&
          item.status !== "draft_internal" &&
          item.status !== "unassigned" &&
          item.pendingCorrectionsCount === 0 &&
          !item.brandBriefPendingReview
        ) {
          return false;
        }
      } else if (stageFilter !== "all" && item.status !== stageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.artistName.toLowerCase().includes(q) ||
        item.workspaceName.toLowerCase().includes(q) ||
        item.primaryGenre.toLowerCase().includes(q)
      );
    });
  }, [items, stageFilter, search]);

  const selectedItem = useMemo(
    () => items.find((i) => i.workspaceId === selectedWorkspaceId) || null,
    [items, selectedWorkspaceId]
  );

  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/50">
            <Palette className="w-4 h-4 text-[#FF1E1E]" />
            <span>KeedoHub Creative Department</span>
          </div>
          <h2 className="text-xl font-semibold text-white">Creative Identity Pipeline</h2>
          <p className="text-xs text-white/55">
            Develop artist visual directions, manage private Creative Department guidelines, and publish versions for mandatory artist approval.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Stage summary pills (button filters, minimal count readouts) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
        {[
          { id: "all", label: "All Artists", value: counts.totalArtists },
          {
            id: "attention",
            label: "Needs Action",
            value: items.filter(
              (item) =>
                item.status === "changes_requested" ||
                item.status === "unassigned" ||
                item.status === "draft_internal" ||
                item.status === "internal_review" ||
                item.pendingCorrectionsCount > 0 ||
                Boolean(item.brandBriefPendingReview)
            ).length,
          },
          { id: "unassigned", label: "Not Started", value: counts.unassigned },
          { id: "draft_internal", label: "In Development", value: counts.draft_internal },
          { id: "internal_review", label: "Internal Review", value: counts.internal_review },
          { id: "pending_artist_approval", label: "Awaiting Artist", value: counts.pending_artist_approval },
          { id: "approved", label: "Approved", value: counts.approved },
        ].map((st) => {
          const active = stageFilter === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setStageFilter(st.id)}
              className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                active
                  ? "border-[#FF1E1E]/60 bg-[#FF1E1E]/[0.08] text-white"
                  : "border-white/[0.07] bg-[#111115] text-white/70 hover:bg-white/[0.03]"
              }`}
            >
              <div className="text-[11px] text-white/50 truncate">{st.label}</div>
              <div className="text-lg font-semibold tabular-nums mt-0.5 text-white">{st.value}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column: Artist list */}
        <div className="lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#111115] overflow-hidden">
          <div className="p-3.5 border-b border-white/[0.07]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search artist or genre..."
                className="w-full rounded-lg border border-white/[0.09] bg-[#0B0B0E] pl-8 pr-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/25"
              />
            </div>
          </div>

          <div className="max-h-[720px] overflow-y-auto divide-y divide-white/[0.05]">
            {loading ? (
              <div className="p-6 text-center text-xs text-white/45">Loading artist pipeline…</div>
            ) : filteredItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-white/45">
                No artist workspaces match this filter.
              </div>
            ) : (
              filteredItems.map((item) => {
                const selected = item.workspaceId === selectedWorkspaceId;
                const badgeClass =
                  STAGE_BADGE_CLASSES[item.status] || STAGE_BADGE_CLASSES.unassigned;
                return (
                  <button
                    key={item.workspaceId}
                    type="button"
                    onClick={() => setSelectedWorkspaceId(item.workspaceId)}
                    className={`w-full p-3.5 text-left transition-colors cursor-pointer ${
                      selected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {item.artistName || item.workspaceName}
                        </div>
                        <div className="text-[11px] text-white/45 truncate">
                          {item.primaryGenre || "Genre unset"} · {item.versionsCount} version
                          {item.versionsCount === 1 ? "" : "s"}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-medium ${badgeClass}`}
                      >
                        {item.statusLabel}
                      </span>
                    </div>
                    {(item.brandBriefPendingReview ||
                      item.pendingCorrectionsCount > 0 ||
                      item.artistFeedback) && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300 truncate">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {item.brandBriefPendingReview
                            ? `3D Brand Brief awaiting review${
                                item.brandBriefNote ? ` · ${item.brandBriefNote}` : ""
                              }`
                            : item.artistFeedback ||
                              `${item.pendingCorrectionsCount} pending DNA correction request(s)`}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right column: Selected Artist Creative Identity Studio */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedItem ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-10 text-center text-xs text-white/45">
              Select an artist from the pipeline to develop or review their Creative Identity.
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-white truncate">
                      {selectedItem.artistName || selectedItem.workspaceName}
                    </h3>
                    {selectedItem.hasActiveApprovedVersion ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" />
                        v{selectedItem.activeVersionNumber || 1} Approved
                      </span>
                    ) : (
                      <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-white/60">
                        {selectedItem.statusLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/45 mt-0.5">
                    Workspace: {selectedItem.workspaceName}
                    {selectedItem.activeDirectionName ? ` · Active: ${selectedItem.activeDirectionName}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenArtworkStudio(selectedItem.workspaceId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    <span>Artwork Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenWorkspace(selectedItem.workspaceName, selectedItem.workspaceId)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Workspace</span>
                  </button>
                </div>
              </div>

              {loadingDetail ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-8 text-center text-xs text-white/45">
                  Loading Artist DNA &amp; Creative Identity versions…
                </div>
              ) : (
                <AdminArtistDnaPanel
                  workspaceId={selectedItem.workspaceId}
                  workspaceName={selectedItem.workspaceName}
                  artistDna={selectedDna}
                  canEdit={canEdit}
                  onUpdated={(updatedDna) => {
                    setSelectedDna(updatedDna);
                    void loadOverview();
                    onRefreshStats?.();
                  }}
                  onNotify={(msg, type) => onNotify?.(msg, type)}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
