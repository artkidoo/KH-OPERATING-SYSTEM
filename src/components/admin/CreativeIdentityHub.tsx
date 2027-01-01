import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import { SystemAdminRole } from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import { AdminArtistDnaPanel } from "./AdminArtistDnaPanel";
import {
  ACTIVE_RELEASE_COVER_DIRECTIONS_META,
  ARCHIVED_RELEASE_COVER_DIRECTIONS_META,
  DirectionSampleCover,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
} from "../workspace/artworkCatalog";
import {
  IDENTITY_SCALE_DIMENSIONS,
  TOTAL_UNIQUE_IDENTITY_COMBINATIONS,
  UNIFIED_CREATIVE_IDENTITY_STYLES,
  generateCreativeIdentityRecipe,
} from "../../utils/creativeIdentityScale";

export interface CreativeIdentityHubProps {
  currentUserRole: SystemAdminRole;
  initialWorkspaceId?: string | null;
  onClearInitialWorkspace?: () => void;
  onOpenWorkspace: (wsName: string, wsId: string) => void;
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

  // Unified canonical Creative Identity Illustrated Styles & Scale Engine state
  const [hubView, setHubView] = useState<"pipeline" | "styles">("pipeline");
  const [sampleTitle, setSampleTitle] = useState("SAMPLE");
  const [sampleArtist, setSampleArtist] = useState("Keedohub");
  const [sampleShowOverlay, setSampleShowOverlay] = useState(true);
  const [styleFilter, setStyleFilter] = useState<
    "all" | "identity" | "cover" | "lineart" | "free" | "pro"
  >("all");
  const [inspectedStyleId, setInspectedStyleId] = useState<string | null>(null);
  const [pendingStyleApply, setPendingStyleApply] = useState<{
    directionId: string;
    nonce: number;
  } | null>(null);
  const [variationSeed, setVariationSeed] = useState("Keedohub Artist");
  const [variationArchetypeId, setVariationArchetypeId] = useState<string>(
    UNIFIED_CREATIVE_IDENTITY_STYLES[0]?.id || ""
  );
  const [variationNonce, setVariationNonce] = useState(0);
  const [copiedRecipe, setCopiedRecipe] = useState<"id" | "brief" | null>(null);

  const activeRecipe = useMemo(
    () =>
      generateCreativeIdentityRecipe(
        variationNonce > 0 ? `${variationSeed} #${variationNonce}` : variationSeed,
        variationArchetypeId || undefined
      ),
    [variationSeed, variationArchetypeId, variationNonce]
  );

  const handleCopyText = useCallback(
    async (text: string, mode: "id" | "brief") => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedRecipe(mode);
        onNotify?.(
          mode === "id"
            ? `Copied identity code ${activeRecipe.fingerprint}`
            : "Copied full Creative Identity variation brief",
          "success"
        );
        window.setTimeout(() => setCopiedRecipe(null), 1800);
      } catch {
        onNotify?.("Could not copy to clipboard", "error");
      }
    },
    [activeRecipe.fingerprint, onNotify]
  );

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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#0B0B0E]">
            <button
              type="button"
              onClick={() => setHubView("pipeline")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                hubView === "pipeline"
                  ? "bg-[#FF1E1E] text-white"
                  : "text-white/65 hover:text-white"
              }`}
            >
              Artist Pipeline ({counts.totalArtists})
            </button>
            <button
              type="button"
              onClick={() => setHubView("styles")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                hubView === "styles"
                  ? "bg-[#FF1E1E] text-white"
                  : "text-white/65 hover:text-white"
              }`}
            >
              Creative Identity Styles ({UNIFIED_CREATIVE_IDENTITY_STYLES.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {hubView === "pipeline" && (
      <>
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
                            ? `Creative Identity brief awaiting review${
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
                  pendingStyleApply={pendingStyleApply}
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
      </>
      )}

      {/* UNIFIED CANONICAL CREATIVE IDENTITY STYLES & VARIATION ENGINE */}
      {hubView === "styles" && (() => {
        const allStyles = UNIFIED_CREATIVE_IDENTITY_STYLES;
        const filteredStyles = allStyles.filter((dir) => {
          if (styleFilter === "identity") return dir.sourceCategory === "artist_identity";
          if (styleFilter === "cover") return dir.sourceCategory === "cover_art";
          if (styleFilter === "free") return dir.tierAccess === "free";
          if (styleFilter === "pro") return dir.tierAccess === "pro";
          if (styleFilter === "lineart") {
            return /line[- ]?art|hand[- ]?inked|graphic[- ]?novel|underground-hip-hop|panorama|comic/i.test(
              `${dir.id} ${dir.familyLabel} ${dir.lineworkAndShading}`
            );
          }
          return true;
        });
        const effTitle = sampleTitle.trim() || "SAMPLE";
        const effArtist = sampleArtist.trim() || "Keedohub";

        return (
          <div className="space-y-5">
            {/* Combinatorial Variation Engine for Millions of Unique Artists */}
            <div className="rounded-2xl border border-[#FF1E1E]/25 bg-[#111115] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      Identity Scale Engine · {TOTAL_UNIQUE_IDENTITY_COMBINATIONS.toLocaleString()} Unique Cohesive Recipes
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-white">
                    Turn {allStyles.length} Active Illustrated Archetypes into Millions of Unique Artist Identities
                  </h3>
                  <p className="text-xs text-white/55 max-w-3xl">
                    Every artist shares one of KeedoHub&apos;s {allStyles.length} active canonical directions ({ILLUSTRATED_IDENTITY_DIRECTIONS.length} Artist Visual Identity + {ACTIVE_RELEASE_COVER_DIRECTIONS_META.length} Active Release Cover Directions across 5 visual families) paired deterministically across palette, typography, composition, texture, lighting, motion, and signature motif. {ARCHIVED_RELEASE_COVER_DIRECTIONS_META.length} legacy photo-oriented directions remain archived for historical compatibility.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyText(activeRecipe.fingerprint, "id")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] px-3 py-1.5 text-xs font-mono font-bold text-white hover:border-white/30 cursor-pointer"
                  >
                    {copiedRecipe === "id" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{activeRecipe.fingerprint}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVariationNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>New Variation</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-4 space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[10px] font-mono uppercase text-white/50">Artist / Project Seed</span>
                    <input
                      type="text"
                      value={variationSeed}
                      onChange={(e) => {
                        setVariationSeed(e.target.value);
                        setVariationNonce(0);
                      }}
                      placeholder="Enter artist name or workspace ID..."
                      className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-mono uppercase text-white/50">
                      Core Archetype ({allStyles.length})
                    </span>
                    <select
                      value={variationArchetypeId}
                      onChange={(e) => {
                        setVariationArchetypeId(e.target.value);
                        setVariationNonce(0);
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    >
                      {allStyles.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.sourceLabel})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-center gap-1.5 pt-1">
                    {activeRecipe.swatchHexes.map((hex, i) => (
                      <div key={i} className="flex-1 rounded-md border border-white/15 overflow-hidden bg-[#0B0B0E]">
                        <div className="h-6" style={{ backgroundColor: hex }} />
                        <div className="px-1.5 py-0.5 text-[9px] font-mono text-white/70 text-center">
                          {hex}
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(activeRecipe.directionBrief, "brief")}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    {copiedRecipe === "brief" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedRecipe === "brief" ? "Brief Copied" : "Copy Art Direction Recipe"}</span>
                  </button>
                </div>

                <div className="lg:col-span-8 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: "Archetype", value: activeRecipe.archetype.name },
                      { label: "Palette Mood", value: activeRecipe.palette.label },
                      { label: "Typography", value: activeRecipe.typography.label },
                      { label: "Composition", value: activeRecipe.composition.label },
                      { label: "Texture", value: activeRecipe.texture.label },
                      { label: "Lighting", value: activeRecipe.lighting.label },
                      { label: "Motion", value: activeRecipe.motion.label },
                      { label: "Signature Motif", value: activeRecipe.motif.label },
                    ].map((layer) => (
                      <div
                        key={layer.label}
                        className="rounded-lg border border-white/[0.08] bg-[#0B0B0E] p-2.5 space-y-0.5"
                      >
                        <div className="text-[9px] font-mono uppercase tracking-wider text-white/45">
                          {layer.label}
                        </div>
                        <div className="text-[11px] font-semibold text-white leading-snug">
                          {layer.value}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-white/45 pt-1">
                    {IDENTITY_SCALE_DIMENSIONS.map((d, idx) => (
                      <span key={d.key}>
                        {idx > 0 ? "× " : ""}
                        <strong className="text-white/80">{d.count}</strong> {d.label}
                      </span>
                    ))}
                    <span>
                      = <strong className="text-[#FF1E1E]">{TOTAL_UNIQUE_IDENTITY_COMBINATIONS.toLocaleString()}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Unified Canonical Style Visual Library */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-5">
              <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-white/[0.07] pb-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                    Unified Creative Identity Library · {allStyles.length} Active Illustrated Styles
                  </p>
                  <h3 className="text-base font-semibold text-white">
                    Creative Identity Style Previews — &ldquo;{effTitle}&rdquo; by {effArtist}
                  </h3>
                  <p className="text-xs text-white/55 max-w-2xl">
                    Combines all {ILLUSTRATED_IDENTITY_DIRECTIONS.length} Artist Visual Identity Styles and {ACTIVE_RELEASE_COVER_DIRECTIONS_META.length} Active Release Cover Art Directions inside the canonical Cover Art Brain ({ARCHIVED_RELEASE_COVER_DIRECTIONS_META.length} legacy photo-oriented release directions archived without deletion).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs">
                    <span className="text-[10px] font-mono uppercase text-white/45">Title</span>
                    <input
                      type="text"
                      value={sampleTitle}
                      onChange={(e) => setSampleTitle(e.target.value)}
                      placeholder="SAMPLE"
                      aria-label="Visual identity sample title"
                      className="w-24 bg-transparent text-xs font-bold text-white focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs">
                    <span className="text-[10px] font-mono uppercase text-white/45">Artist</span>
                    <input
                      type="text"
                      value={sampleArtist}
                      onChange={(e) => setSampleArtist(e.target.value)}
                      placeholder="Keedohub"
                      aria-label="Visual identity sample artist"
                      className="w-24 bg-transparent text-xs font-bold text-white focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSampleShowOverlay((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      sampleShowOverlay
                        ? "border-[#FF1E1E]/60 bg-[#FF1E1E]/15 text-white"
                        : "border-white/10 bg-[#0B0B0E] text-white/60"
                    }`}
                  >
                    {sampleShowOverlay ? "Title Overlay: ON" : "Clean Art Only"}
                  </button>
                  {(sampleTitle !== "SAMPLE" || sampleArtist !== "Keedohub" || !sampleShowOverlay) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSampleTitle("SAMPLE");
                        setSampleArtist("Keedohub");
                        setSampleShowOverlay(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs font-semibold text-white/70 hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset SAMPLE</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All Styles (${allStyles.length})` },
                      {
                        id: "identity",
                        label: `Artist Identity (${ILLUSTRATED_IDENTITY_DIRECTIONS.length})`,
                      },
                      {
                        id: "cover",
                        label: `Cover Art Directions (${ACTIVE_RELEASE_COVER_DIRECTIONS_META.length})`,
                      },
                      {
                        id: "lineart",
                        label: `Hand-Drawn & Comic Ink (${
                          allStyles.filter((d) =>
                            /line[- ]?art|hand[- ]?inked|graphic[- ]?novel|underground-hip-hop|panorama|comic/i.test(
                              `${d.id} ${d.familyLabel} ${d.lineworkAndShading}`
                            )
                          ).length
                        })`,
                      },
                      {
                        id: "free",
                        label: `Free & Pro (${allStyles.filter((d) => d.tierAccess === "free").length})`,
                      },
                      {
                        id: "pro",
                        label: `Pro Only (${allStyles.filter((d) => d.tierAccess === "pro").length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStyleFilter(f.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                        styleFilter === f.id
                          ? "bg-[#FF1E1E] text-white border-transparent"
                          : "border-white/10 bg-[#0B0B0E] text-white/60 hover:text-white"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {selectedItem && (
                  <span className="text-[11px] text-white/55">
                    Active Target Artist: <strong className="text-white">{selectedItem.artistName || selectedItem.workspaceName}</strong>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
                {filteredStyles.map((dir, index) => (
                  <div
                    key={dir.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-2.5 flex flex-col justify-between gap-2.5 hover:border-white/25 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setInspectedStyleId(dir.id)}
                        className="group relative block w-full rounded-lg overflow-hidden cursor-pointer"
                      >
                        <DirectionSampleCover
                          directionId={dir.id}
                          swatches={dir.swatchHexes}
                          directionName={dir.name}
                          releaseTitle={effTitle}
                          artistName={effArtist}
                          typographyPairing={dir.typographyPairing}
                          showTypography={sampleShowOverlay}
                          sampleMode={dir.sourceCategory === "cover_art" ? "cover_art" : "visual_identity"}
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                          <span className="inline-flex items-center gap-1 rounded-md bg-black/80 border border-white/20 px-2.5 py-1 text-[11px] font-bold text-white">
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </span>
                        </div>
                      </button>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono uppercase text-white/45">
                          <span className="text-[#FF1E1E] font-bold truncate">
                            {String(index + 1).padStart(2, "0")} · {dir.sourceCategory === "cover_art" ? "Cover Art" : "Identity"}
                          </span>
                          <span className="shrink-0">{dir.tierAccess}</span>
                        </div>
                        <h4 className="text-xs font-bold text-white leading-snug">{dir.name}</h4>
                        <p className="text-[11px] text-white/55 line-clamp-2 leading-relaxed">
                          {dir.tagline}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setVariationArchetypeId(dir.id);
                          setVariationNonce(0);
                        }}
                        className="rounded-md border border-white/10 px-2 py-1 text-[10px] font-semibold text-white/75 hover:border-white/30 cursor-pointer"
                      >
                        Vary
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectedStyleId(dir.id)}
                        className="rounded-md border border-white/10 px-2 py-1 text-[10px] font-semibold text-white/80 hover:border-white/30 cursor-pointer"
                      >
                        Inspect
                      </button>
                      {canEdit && selectedItem && (
                        <button
                          type="button"
                          onClick={() => {
                            setPendingStyleApply({ directionId: dir.id, nonce: Date.now() });
                            setHubView("pipeline");
                          }}
                          className="rounded-md bg-[#FF1E1E] px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer hover:opacity-90"
                        >
                          Use
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* LARGE CREATIVE IDENTITY STYLE INSPECTOR MODAL */}
      {inspectedStyleId && (() => {
        const list = UNIFIED_CREATIVE_IDENTITY_STYLES;
        const idx = list.findIndex((d) => d.id === inspectedStyleId);
        const dir = idx >= 0 ? list[idx] : null;
        if (!dir) return null;
        const prevDir = list[(idx - 1 + list.length) % list.length];
        const nextDir = list[(idx + 1) % list.length];
        const effTitle = sampleTitle.trim() || "SAMPLE";
        const effArtist = sampleArtist.trim() || "Keedohub";

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`${dir.name} creative identity inspector`}
            onClick={() => setInspectedStyleId(null)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#111115] p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                    Creative Identity Style {String(idx + 1).padStart(2, "0")} of {list.length} · {dir.sourceLabel} · {dir.familyLabel}
                  </p>
                  <h3 className="text-lg font-bold text-white">{dir.name}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setInspectedStyleId(prevDir.id)}
                    className="rounded-lg border border-white/10 bg-[#0B0B0E] p-1.5 text-white/70 hover:text-white cursor-pointer"
                    aria-label="Previous creative identity style"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedStyleId(nextDir.id)}
                    className="rounded-lg border border-white/10 bg-[#0B0B0E] p-1.5 text-white/70 hover:text-white cursor-pointer"
                    aria-label="Next creative identity style"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedStyleId(null)}
                    className="rounded-lg border border-white/10 bg-[#0B0B0E] p-1.5 text-white/70 hover:text-white cursor-pointer"
                    aria-label="Close inspector"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-6 space-y-2.5">
                  <div className="rounded-xl overflow-hidden border border-white/15">
                    <DirectionSampleCover
                      directionId={dir.id}
                      swatches={dir.swatchHexes}
                      directionName={dir.name}
                      releaseTitle={effTitle}
                      artistName={effArtist}
                      typographyPairing={dir.typographyPairing}
                      showTypography={sampleShowOverlay}
                      sampleMode={dir.sourceCategory === "cover_art" ? "cover_art" : "visual_identity"}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-white/55 font-mono">
                    <span>
                      {dir.sourceLabel} Sample · &ldquo;{effTitle}&rdquo; — {effArtist}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSampleShowOverlay((v) => !v)}
                      className="rounded border border-white/15 px-2 py-0.5 text-white cursor-pointer"
                    >
                      {sampleShowOverlay ? "Hide Overlay" : "Show SAMPLE Overlay"}
                    </button>
                  </div>
                </div>

                <div className="md:col-span-6 space-y-3 text-xs">
                  <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-[#FF1E1E] font-bold">Visual Ethos</span>
                    <p className="text-white leading-relaxed">{dir.tagline}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-white/50 font-bold">Visual Language</span>
                    <p className="text-white/75 leading-relaxed">{dir.visualLanguage}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-white/50 font-bold">Linework &amp; Shading</span>
                    <p className="text-white/75 leading-relaxed">{dir.lineworkAndShading}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-white/50 font-bold">Color &amp; Texture</span>
                    <p className="text-white/75 leading-relaxed">
                      {dir.colorStrategy}. Surface: {dir.textureNotes}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {dir.swatchHexes.map((hex, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#0B0B0E] px-2 py-1 text-[10px] font-mono text-white"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-white/25"
                            style={{ backgroundColor: hex }}
                          />
                          {hex}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setVariationArchetypeId(dir.id);
                          setVariationNonce(0);
                          setInspectedStyleId(null);
                        }}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.06] cursor-pointer"
                      >
                        Load in Scale Engine
                      </button>
                      {canEdit && selectedItem && (
                        <button
                          type="button"
                          onClick={() => {
                            setPendingStyleApply({ directionId: dir.id, nonce: Date.now() });
                            setInspectedStyleId(null);
                            setHubView("pipeline");
                          }}
                          className="rounded-lg bg-[#FF1E1E] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          Apply to {selectedItem.artistName || "Artist"} Draft
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
