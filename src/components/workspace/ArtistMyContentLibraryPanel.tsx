import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Share2,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import type {
  ArtistContentAssetPublicDTO,
  ArtistContentStudioAspectRatio,
  ContentStudioEnrichedContentItemDTO,
  ContentStudioItemStatus,
  ContentStudioPillarId,
  ContentStudioPillarMeta,
  ContentStudioPlatform,
  ContentStudioPlatformMeta,
  ContentStudioSocialConnectorReadiness,
  ContentStudioWorkflowInsights,
} from "../../types";

const LIFECYCLE_FILTERS: Array<{ id: ContentStudioItemStatus | ""; label: string }> = [
  { id: "", label: "All States" },
  { id: "idea", label: "Idea" },
  { id: "in_production", label: "In Production" },
  { id: "awaiting_artist_review", label: "Awaiting Artist Review" },
  { id: "revision_requested", label: "Revision Requested" },
  { id: "approved", label: "Approved" },
  { id: "ready_to_publish", label: "Ready to Publish" },
  { id: "published", label: "Published" },
  { id: "archived", label: "Archived" },
];

function formatLifecycleLabel(status: ContentStudioItemStatus): string {
  switch (status) {
    case "idea":
      return "Idea";
    case "in_production":
      return "In Production";
    case "awaiting_artist_review":
      return "Awaiting Artist Review";
    case "revision_requested":
      return "Revision Requested";
    case "approved":
      return "Approved";
    case "ready_to_publish":
      return "Ready to Publish";
    case "published":
      return "Published";
    case "archived":
      return "Archived";
    default:
      return status;
  }
}

function lifecycleColorClass(status: ContentStudioItemStatus): string {
  if (status === "published") return "text-emerald-400";
  if (status === "approved" || status === "ready_to_publish") return "text-emerald-300";
  if (status === "awaiting_artist_review") return "text-amber-300";
  if (status === "revision_requested") return "text-sky-300";
  if (status === "archived") return "text-zinc-500";
  return "text-zinc-300";
}

export function ArtistMyContentLibraryPanel({
  onNotify,
  onCountChange,
  onGoToProducer,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onCountChange?: (count: number) => void;
  onGoToProducer?: () => void;
}) {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.id;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pillars, setPillars] = useState<ContentStudioPillarMeta[]>([]);
  const [platforms, setPlatforms] = useState<ContentStudioPlatformMeta[]>([]);
  const [items, setItems] = useState<ContentStudioEnrichedContentItemDTO[]>([]);
  const [totalItemsCount, setTotalItemsCount] = useState(0);
  const [insights, setInsights] = useState<ContentStudioWorkflowInsights | null>(null);
  const [readiness, setReadiness] = useState<ContentStudioSocialConnectorReadiness | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ContentStudioItemStatus | "">("");
  const [pillarFilter, setPillarFilter] = useState<ContentStudioPillarId | "">("");
  const [platformFilter, setPlatformFilter] = useState<ContentStudioPlatform | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"updated_desc" | "updated_asc" | "scheduled_asc" | "title_asc">("updated_desc");

  // Selected item & pane tabs
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"dossier" | "publish" | "history">("dossier");
  const [showInsightsDetail, setShowInsightsDetail] = useState(false);

  // Quick Save Idea form
  const [ideaOpen, setIdeaOpen] = useState(false);
  const [ideaTitle, setIdeaTitle] = useState("");
  const [ideaNotes, setIdeaNotes] = useState("");
  const [ideaPillar, setIdeaPillar] = useState<ContentStudioPillarId>("identity_story");
  const [ideaPlatform, setIdeaPlatform] = useState<ContentStudioPlatform>("instagram");
  const [ideaDate, setIdeaDate] = useState("");
  const [savingIdea, setSavingIdea] = useState(false);

  // Social Publishing Desk state
  const [deskPlatform, setDeskPlatform] = useState<ContentStudioPlatform>("instagram");
  const [pubDate, setPubDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pubUrl, setPubUrl] = useState("");
  const [pubNotes, setPubNotes] = useState("");
  const [confirmedPosted, setConfirmedPosted] = useState(false);
  const [markingPublished, setMarkingPublished] = useState(false);

  // Item actions
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Authenticated private image blob cache
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const assetUrlsRef = useRef<Record<string, string>>({});
  const assetRequestedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      Object.values(assetUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      assetUrlsRef.current = {};
    };
  }, []);

  const loadLibrary = useCallback(
    async (silent = false) => {
      if (!workspaceId) return;
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const [foundationRes, listRes] = await Promise.all([
          api.contentStudio.planner.getFoundation(workspaceId),
          api.contentStudio.producer.listItems(workspaceId, {
            q: searchQuery.trim() || undefined,
            status: statusFilter || undefined,
            pillarId: pillarFilter || undefined,
            platform: platformFilter || undefined,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
            sort: sortBy,
          }),
        ]);
        setPillars(foundationRes.pillars || []);
        setPlatforms(foundationRes.platforms || []);
        const loaded = listRes.items || [];
        setItems(loaded);
        setTotalItemsCount(listRes.totalItemsCount ?? loaded.length);
        setInsights(listRes.insights || null);
        setReadiness(listRes.publishingReadiness || null);
        if (onCountChange) {
          onCountChange(listRes.totalItemsCount ?? loaded.length);
        }
        setSelectedItemId((prev) =>
          prev && loaded.some((i) => i.id === prev) ? prev : loaded[0]?.id || null
        );
      } catch (err: any) {
        const msg = err?.message || "Could not load My Content library.";
        setError(msg);
        onNotify(msg, "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [workspaceId, searchQuery, statusFilter, pillarFilter, platformFilter, dateFrom, dateTo, sortBy, onCountChange, onNotify]
  );

  useEffect(() => {
    Object.values(assetUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    assetUrlsRef.current = {};
    assetRequestedRef.current.clear();
    setAssetUrls({});
    void loadLibrary(false);
  }, [workspaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLibrary(true);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [searchQuery, statusFilter, pillarFilter, platformFilter, dateFrom, dateTo, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch private authenticated artwork thumbnails for visible library items
  useEffect(() => {
    if (!workspaceId || items.length === 0) return;
    let cancelled = false;
    const allAssets = items.flatMap((i) => i.assets || []);
    const pending = allAssets.filter(
      (a) => !assetRequestedRef.current.has(a.id) && !assetUrlsRef.current[a.id]
    );
    if (pending.length === 0) return;

    pending.forEach((a) => assetRequestedRef.current.add(a.id));
    void Promise.all(
      pending.map(async (asset) => {
        try {
          const blob = await api.contentStudio.producer.fetchPrivateAssetBlob(workspaceId, asset.id, false);
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          assetUrlsRef.current[asset.id] = url;
          setAssetUrls((prev) => ({ ...prev, [asset.id]: url }));
        } catch {
          /* ignore broken preview gracefully */
        }
      })
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, items]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) || null,
    [items, selectedItemId]
  );

  // Sync default Social Publishing Desk platform when item changes
  useEffect(() => {
    if (!selectedItem) return;
    const preferred = selectedItem.targetPlatforms[0] || "instagram";
    setDeskPlatform(preferred);
    setPubUrl("");
    setPubNotes("");
    setConfirmedPosted(false);
  }, [selectedItem?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const activePlatformPackage = useMemo(() => {
    if (!selectedItem) return null;
    return (
      selectedItem.platformPackages?.[deskPlatform] ||
      selectedItem.platformPackages?.[selectedItem.targetPlatforms[0] || "instagram"] ||
      Object.values(selectedItem.platformPackages || {})[0] ||
      null
    );
  }, [selectedItem, deskPlatform]);

  const deskMatchedAsset = useMemo(() => {
    if (!selectedItem || !selectedItem.assets?.length) return null;
    if (activePlatformPackage?.recommendedAssetId) {
      const hit = selectedItem.assets.find((a) => a.id === activePlatformPackage.recommendedAssetId);
      if (hit) return hit;
    }
    return selectedItem.assets[0];
  }, [selectedItem, activePlatformPackage]);

  const handleCopy = async (key: string, text: string, label = "Copied text.") => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
      onNotify(label, "success");
    } catch {
      onNotify("Could not copy text to clipboard.", "error");
    }
  };

  const handleDownloadAsset = async (
    item: ContentStudioEnrichedContentItemDTO,
    asset: ArtistContentAssetPublicDTO
  ) => {
    if (!workspaceId) return;
    setDownloadingAssetId(asset.id);
    try {
      const blob = await api.contentStudio.producer.fetchPrivateAssetBlob(workspaceId, asset.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const slug = (item.title || "keedohub-content")
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);
      const ext = asset.mimeType === "image/jpeg" ? "jpg" : asset.mimeType === "image/webp" ? "webp" : "png";
      a.download = `${slug}-v${asset.version}-${asset.aspectRatio.replace(":", "x")}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify("Artwork downloaded. Status remains unchanged until you mark it as posted.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Could not download artwork.", "error");
    } finally {
      setDownloadingAssetId(null);
    }
  };

  const handleStatusChange = async (itemId: string, nextStatus: ContentStudioItemStatus) => {
    if (!workspaceId) return;
    setStatusUpdating(true);
    try {
      await api.contentStudio.producer.updateItemStatus(workspaceId, itemId, nextStatus);
      await loadLibrary(true);
      onNotify(`Moved item to ${formatLifecycleLabel(nextStatus)}.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Status transition could not be saved.", "error");
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleQuickApprove = async (itemId: string, readyToPublish: boolean) => {
    if (!workspaceId) return;
    setStatusUpdating(true);
    try {
      await api.contentStudio.producer.reviewItem(workspaceId, itemId, {
        decision: "approved",
        readyToPublish,
        note: "Approved in My Content library.",
      });
      await loadLibrary(true);
      onNotify(readyToPublish ? "Approved and marked Ready to Publish." : "Item approved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not approve item.", "error");
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleMarkPublished = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !selectedItem) return;
    if (!confirmedPosted) {
      onNotify("Please confirm you have manually posted this content first.", "error");
      return;
    }
    setMarkingPublished(true);
    try {
      await api.contentStudio.producer.markPublished(workspaceId, selectedItem.id, {
        platform: deskPlatform,
        publishedDate: pubDate || undefined,
        assetId: deskMatchedAsset?.id,
        aspectRatio: deskMatchedAsset?.aspectRatio,
        postUrl: pubUrl.trim() || undefined,
        notes: pubNotes.trim() || undefined,
      });
      setPubUrl("");
      setPubNotes("");
      setConfirmedPosted(false);
      await loadLibrary(true);
      onNotify(`Recorded manual post for ${activePlatformPackage?.label || deskPlatform}.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not save publishing record.", "error");
    } finally {
      setMarkingPublished(false);
    }
  };

  const handleCreateIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || ideaTitle.trim().length < 2) {
      onNotify("Enter an idea title first.", "error");
      return;
    }
    setSavingIdea(true);
    try {
      const res = await api.contentStudio.producer.createIdeaItem(workspaceId, {
        title: ideaTitle.trim(),
        conceptSummary: ideaNotes.trim() || ideaTitle.trim(),
        pillarId: ideaPillar,
        targetPlatforms: [ideaPlatform],
        scheduledPublishDate: ideaDate || undefined,
      });
      setIdeaTitle("");
      setIdeaNotes("");
      setIdeaDate("");
      setIdeaOpen(false);
      await loadLibrary(true);
      if (res.item?.id) setSelectedItemId(res.item.id);
      onNotify("Saved content idea to your library.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not save idea.", "error");
    } finally {
      setSavingIdea(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("");
    setPillarFilter("");
    setPlatformFilter("");
    setDateFrom("");
    setDateTo("");
  };

  if (loading && items.length === 0 && !insights) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-8 text-xs text-zinc-400">
        Loading your Content Library and publishing desk…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. WORKFLOW CONSISTENCY & HISTORY LEDGER (Honest internal workflow metrics only) */}
      {insights && (
        <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black tracking-tight text-white">
                My Content Library &amp; Social Publishing Desk
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Permanent non-release archive, platform-prepared captions, and verified manual posting log.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowInsightsDetail((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Consistency &amp; Pillars</span>
                {showInsightsDetail ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => void loadLibrary(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Flat 1px-divided KPI Ledger */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
            {[
              { label: "Total Produced", value: insights.totalContentProduced, sub: `${insights.inPipelineHiddenCount} in production` },
              { label: "Approved", value: insights.approvedCount, sub: `${insights.unpublishedApprovedCount} awaiting post` },
              { label: "Published", value: insights.publishedCount, sub: `${insights.totalPublicationsCount} total posts` },
              { label: "Needs Review", value: insights.outstandingApprovalsCount, sub: `${insights.revisionRequestedCount} in revision` },
              { label: "Upcoming", value: insights.upcomingContentCount, sub: "Scheduled dates" },
              {
                label: "4-Week Cadence",
                value: `${insights.weeklyPostingConsistency.activeWeeksLast4}/4 wks`,
                sub: `${insights.weeklyPostingConsistency.postsLast30Days} posts / 30d`,
              },
            ].map((stat) => (
              <div key={stat.label} className="px-4 py-3.5">
                <div className="text-[11px] font-medium text-zinc-400">{stat.label}</div>
                <div className="text-lg font-black text-white tabular-nums mt-0.5">{stat.value}</div>
                <div className="text-[11px] text-zinc-500 tabular-nums mt-0.5">{stat.sub}</div>
              </div>
            ))}
          </div>

          {/* Expandable Consistency & Pillar Breakdown */}
          {showInsightsDetail && (
            <div className="p-5 border-t border-white/[0.06] bg-[#101014] space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* 8-week cadence */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-white">Weekly Posting Consistency (Last 8 Weeks)</div>
                  <div className="grid grid-cols-8 gap-1.5 items-end h-24 pt-2 border-b border-white/[0.08] pb-2">
                    {insights.weeklyPostingConsistency.recentWeeks.map((w) => {
                      const heightPct = Math.min(100, w.publishedCount === 0 ? 10 : 28 + w.publishedCount * 22);
                      return (
                        <div key={w.weekStart} className="flex flex-col items-center justify-end h-full gap-1">
                          <span className="text-[10px] font-mono tabular-nums text-zinc-400">
                            {w.publishedCount}
                          </span>
                          <div
                            title={`Week of ${w.weekStart}: ${w.publishedCount} posted, ${w.scheduledCount} scheduled`}
                            className={`w-full rounded-sm ${w.publishedCount > 0 ? "bg-emerald-500/80" : "bg-white/[0.08]"}`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 tabular-nums">
                    <span>Streak: {insights.weeklyPostingConsistency.streakWeeks} wk(s)</span>
                    <span>This wk: {insights.weeklyPostingConsistency.publishedThisWeek} · Last wk: {insights.weeklyPostingConsistency.publishedLastWeek}</span>
                  </div>
                </div>

                {/* Pillar Distribution */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-white">Content Pillar Distribution</div>
                  <div className="space-y-1.5">
                    {insights.pillarDistribution
                      .filter((p) => p.producedCount > 0)
                      .slice(0, 6)
                      .map((p) => (
                        <div key={p.pillarId} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-300 truncate">{p.label}</span>
                            <span className="font-mono tabular-nums text-zinc-400">
                              {p.producedCount} ({p.sharePercent}%) · {p.publishedCount} posted
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-white/[0.06] rounded-sm overflow-hidden">
                            <div
                              className="h-full bg-[#FF1E1E]"
                              style={{ width: `${Math.max(4, p.sharePercent)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    {insights.pillarDistribution.every((p) => p.producedCount === 0) && (
                      <p className="text-xs text-zinc-500">
                        Pillar distribution populates as drafts or ideas are added to your library.
                      </p>
                    )}
                  </div>
                </div>

                {/* Upcoming & Platform Summary */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-white">Upcoming Scheduled &amp; Platform Split</div>
                  {insights.upcomingItems.length > 0 ? (
                    <div className="space-y-1.5">
                      {insights.upcomingItems.slice(0, 4).map((up) => (
                        <button
                          key={up.id}
                          type="button"
                          onClick={() => setSelectedItemId(up.id)}
                          className="w-full text-left flex items-center justify-between gap-2 text-xs py-1 border-b border-white/[0.06] hover:text-white text-zinc-300 cursor-pointer"
                        >
                          <span className="truncate">{up.title}</span>
                          <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                            {up.scheduledPublishDate}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500">No upcoming scheduled publish dates queued.</p>
                  )}

                  {insights.platformDistribution.length > 0 && (
                    <div className="pt-2 text-[11px] font-mono text-zinc-400">
                      Posted by destination:{" "}
                      {insights.platformDistribution.map((pd) => `${pd.label} (${pd.publishedCount})`).join(" · ")}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-[11px] text-zinc-500 pt-2 border-t border-white/[0.06]">
                {insights.dataTruthGuarantee.note}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. SEARCH, LIFECYCLE & FILTERS + IDEA CAPTURE */}
      <section className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, captions, creative briefs, or hashtags…"
              className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] pl-8 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF1E1E]"
            />
          </div>

          <select
            value={pillarFilter}
            onChange={(e) => setPillarFilter(e.target.value as ContentStudioPillarId | "")}
            aria-label="Filter by content pillar"
            className="rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#FF1E1E]"
          >
            <option value="">All Pillars</option>
            {pillars.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as ContentStudioPlatform | "")}
            aria-label="Filter by platform"
            className="rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#FF1E1E]"
          >
            <option value="">All Platforms</option>
            {platforms.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-zinc-500" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter from date"
              className="rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-2.5 py-1.5 text-xs text-zinc-200 font-mono focus:outline-none"
            />
            <span className="text-zinc-500 text-xs">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter to date"
              className="rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-2.5 py-1.5 text-xs text-zinc-200 font-mono focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort library items"
            className="rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#FF1E1E]"
          >
            <option value="updated_desc">Newest First</option>
            <option value="updated_asc">Oldest First</option>
            <option value="scheduled_asc">Scheduled Date</option>
            <option value="title_asc">Title (A–Z)</option>
          </select>

          {(searchQuery || statusFilter || pillarFilter || platformFilter || dateFrom || dateTo || sortBy !== "updated_desc") && (
            <button
              type="button"
              onClick={() => {
                resetFilters();
                setSortBy("updated_desc");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 py-2 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIdeaOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-3 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap ml-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save Idea</span>
          </button>
        </div>

        {/* Interactive Lifecycle Status Filter Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {LIFECYCLE_FILTERS.map((st) => (
            <button
              key={st.id || "all"}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === st.id
                  ? "bg-white text-[#0B0B0E]"
                  : "bg-[#0B0B0E] text-zinc-400 border border-white/[0.07] hover:text-white"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Quick Idea Saver Drawer */}
        {ideaOpen && (
          <form onSubmit={handleCreateIdea} className="pt-3 border-t border-white/[0.07] grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <input
                type="text"
                value={ideaTitle}
                onChange={(e) => setIdeaTitle(e.target.value)}
                placeholder="Idea title (e.g., Story behind my first acoustic song)"
                className="w-full rounded-lg border border-white/[0.12] bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
              />
            </div>
            <div className="md:col-span-3">
              <select
                value={ideaPillar}
                onChange={(e) => setIdeaPillar(e.target.value as ContentStudioPillarId)}
                className="w-full rounded-lg border border-white/[0.12] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-200"
              >
                {pillars.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <select
                value={ideaPlatform}
                onChange={(e) => setIdeaPlatform(e.target.value as ContentStudioPlatform)}
                className="w-full rounded-lg border border-white/[0.12] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-200"
              >
                {platforms.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <input
                type="date"
                value={ideaDate}
                onChange={(e) => setIdeaDate(e.target.value)}
                className="w-full rounded-lg border border-white/[0.12] bg-[#0B0B0E] px-2.5 py-2 text-xs text-zinc-200 font-mono"
              />
            </div>
            <div className="md:col-span-9">
              <input
                type="text"
                value={ideaNotes}
                onChange={(e) => setIdeaNotes(e.target.value)}
                placeholder="Optional angle, lyrics snippet, or visual notes…"
                className="w-full rounded-lg border border-white/[0.12] bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none"
              />
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIdeaOpen(false)}
                className="px-3 py-2 text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingIdea}
                className="rounded-lg bg-white text-black px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {savingIdea ? "Saving…" : "Save to Library"}
              </button>
            </div>
          </form>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* 3. EDITORIAL MASTER-DETAIL WORKSPACE */}
      {items.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-10 text-center space-y-3">
          <FileText className="w-7 h-7 text-zinc-500 mx-auto" />
          <h3 className="text-sm font-black text-white">
            {totalItemsCount === 0 ? "Your My Content library is empty" : "No content matches your current filters"}
          </h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
            {totalItemsCount === 0
              ? "Save an idea above or submit a request in Requests & Drafts—every delivered visual, caption pack, approval, and post record lives here permanently."
              : "Adjust your search or status/pillar filters to view other items in your library."}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {totalItemsCount > 0 ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-white/[0.12] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Clear All Filters
              </button>
            ) : (
              onGoToProducer && (
                <button
                  type="button"
                  onClick={onGoToProducer}
                  className="rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Open Requests &amp; Drafts
                </button>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT INDEX: Editorial Content Index */}
          <aside className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0B0B0E] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
              <span>Showing {items.length} of {totalItemsCount} items</span>
              <span>
                {sortBy === "updated_asc"
                  ? "Sorted oldest first"
                  : sortBy === "scheduled_asc"
                  ? "Sorted by publish date"
                  : sortBy === "title_asc"
                  ? "Sorted A–Z"
                  : "Sorted newest first"}
              </span>
            </div>
            <div className="divide-y divide-white/[0.06] max-h-[760px] overflow-y-auto">
              {items.map((item) => {
                const isSelected = item.id === selectedItem?.id;
                const leadAsset = item.assets?.[0];
                const thumbUrl = leadAsset ? assetUrls[leadAsset.id] : undefined;
                const displayDate = (item.publishedAt || item.scheduledPublishDate || item.createdAt || "").slice(0, 10);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItemId(item.id)}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3.5 transition-colors cursor-pointer ${
                      isSelected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="w-14 h-14 rounded-lg bg-[#14141A] border border-white/[0.08] shrink-0 overflow-hidden flex items-center justify-center">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-zinc-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                        <span className={`font-bold ${lifecycleColorClass(item.status)}`}>
                          {formatLifecycleLabel(item.status)}
                        </span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="text-zinc-400 truncate">{item.pillarLabel}</span>
                      </div>
                      <div className="text-sm font-bold text-white leading-snug line-clamp-1">
                        {item.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 tabular-nums">
                        <span>{displayDate}</span>
                        <span className="text-zinc-700" aria-hidden="true">·</span>
                        <span>
                          {item.availableRatios.length > 0
                            ? `${item.availableRatios.join(", ")} ready`
                            : "Copy / Concept"}
                        </span>
                        {item.publications.length > 0 && (
                          <>
                            <span className="text-zinc-700" aria-hidden="true">·</span>
                            <span className="text-emerald-400">
                              {item.publications.length} post{item.publications.length === 1 ? "" : "s"}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* RIGHT WORKBENCH: Content Details + Social Publishing Desk + History */}
          {selectedItem && (
            <section className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0B0B0E] overflow-hidden">
              {/* Item Masthead */}
              <div className="p-5 border-b border-white/[0.07] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-bold ${lifecycleColorClass(selectedItem.status)}`}>
                      {formatLifecycleLabel(selectedItem.status)}
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span className="text-zinc-300">{selectedItem.pillarLabel}</span>
                    {selectedItem.visualFamilyLabel && (
                      <>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="text-zinc-400">{selectedItem.visualFamilyLabel}</span>
                      </>
                    )}
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span className="text-zinc-500 font-mono tabular-nums">
                      Created {selectedItem.createdAt.slice(0, 10)}
                    </span>
                  </div>

                  {/* Server-validated lifecycle actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedItem.status === "awaiting_artist_review" && (
                      <button
                        type="button"
                        disabled={statusUpdating}
                        onClick={() => void handleQuickApprove(selectedItem.id, true)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3 h-3" />
                        <span>Approve &amp; Ready</span>
                      </button>
                    )}
                    {selectedItem.status === "approved" && (
                      <button
                        type="button"
                        disabled={statusUpdating}
                        onClick={() => void handleStatusChange(selectedItem.id, "ready_to_publish")}
                        className="inline-flex items-center gap-1 rounded-md bg-white text-black px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3 h-3" />
                        <span>Mark Ready to Publish</span>
                      </button>
                    )}
                    {selectedItem.status === "archived" ? (
                      <button
                        type="button"
                        disabled={statusUpdating}
                        onClick={() => void handleStatusChange(selectedItem.id, "idea")}
                        className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore as Idea</span>
                      </button>
                    ) : (
                      (selectedItem.status === "idea" ||
                        selectedItem.status === "approved" ||
                        selectedItem.status === "ready_to_publish" ||
                        selectedItem.status === "published") && (
                        <button
                          type="button"
                          disabled={statusUpdating}
                          onClick={() => void handleStatusChange(selectedItem.id, "archived")}
                          className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] px-2.5 py-1.5 text-[11px] font-bold text-zinc-400 hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          <Archive className="w-3 h-3" />
                          <span>Archive</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-black text-white leading-snug">{selectedItem.title}</h3>
                  <p className="text-xs text-zinc-400 leading-relaxed mt-1">{selectedItem.conceptSummary}</p>
                </div>

                {/* Sub-pane switcher */}
                <div className="flex items-center gap-1 pt-2">
                  {[
                    { id: "dossier" as const, label: "Content Details & Assets" },
                    { id: "publish" as const, label: "Social Publishing Desk" },
                    {
                      id: "history" as const,
                      label: `Brief & History (${selectedItem.approvals.length + selectedItem.revisions.length + selectedItem.publications.length})`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        detailTab === tab.id
                          ? "bg-[#FF1E1E] text-white"
                          : "bg-white/[0.04] text-zinc-400 hover:text-white"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* PANE A: CONTENT DETAILS & DELIVERED ARTWORK */}
              {detailTab === "dossier" && (
                <div className="p-5 space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-white/[0.06] pb-4">
                    <div>
                      <div className="text-[11px] text-zinc-500">Objective</div>
                      <div className="font-semibold text-zinc-200 mt-0.5">{selectedItem.objectiveLabel}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500">Visual Direction</div>
                      <div className="font-semibold text-zinc-200 mt-0.5">
                        {selectedItem.visualFamilyLabel || "Editorial Standard"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500">Available Ratios</div>
                      <div className="font-mono font-semibold text-zinc-200 mt-0.5 tabular-nums">
                        {selectedItem.availableRatios.length > 0
                          ? selectedItem.availableRatios.join(" · ")
                          : "None rendered"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500">Recommended Platforms</div>
                      <div className="font-semibold text-zinc-200 mt-0.5">
                        {selectedItem.targetPlatforms
                          .map((pid) => platforms.find((p) => p.id === pid)?.label || pid)
                          .join(", ")}
                      </div>
                    </div>
                  </div>

                  {/* Verified Rendered Assets */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                        Delivered Artwork Variants ({selectedItem.assets.length})
                      </h4>
                      <span className="text-[11px] text-zinc-500">
                        Downloading saves the file only — never marks posted
                      </span>
                    </div>
                    {selectedItem.assets.length === 0 ? (
                      <div className="rounded-lg border border-white/[0.07] bg-[#111115] p-4 text-xs text-zinc-400">
                        No final artwork is attached to this item yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {selectedItem.assets.map((asset) => {
                          const url = assetUrls[asset.id];
                          return (
                            <div
                              key={asset.id}
                              className="rounded-lg border border-white/[0.08] bg-[#111115] overflow-hidden"
                            >
                              <div className="aspect-square bg-[#08080A] flex items-center justify-center overflow-hidden">
                                {url ? (
                                  <img
                                    src={url}
                                    alt={`${selectedItem.title} ${asset.aspectRatio}`}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <span className="text-xs text-zinc-500">Loading artwork preview…</span>
                                )}
                              </div>
                              <div className="p-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                                <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                                  v{asset.version} · {asset.aspectRatio}
                                  {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
                                </div>
                                <button
                                  type="button"
                                  disabled={downloadingAssetId === asset.id}
                                  onClick={() => void handleDownloadAsset(selectedItem, asset)}
                                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.14] bg-white/[0.06] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>{downloadingAssetId === asset.id ? "Saving…" : "Download"}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Primary Caption + Alternatives */}
                  <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                        Master Caption &amp; Alternatives
                      </h4>
                      <button
                        type="button"
                        onClick={() => setDetailTab("publish")}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#FF1E1E] hover:underline cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Prepare for Platforms in Publishing Desk</span>
                      </button>
                    </div>
                    {selectedItem.captionDraft && (
                      <div className="rounded-lg border border-white/[0.07] bg-[#111115] p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono text-zinc-400">Primary Draft</span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `main-${selectedItem.id}`,
                                `${selectedItem.captionDraft}${selectedItem.ctaText ? `\n\n${selectedItem.ctaText}` : ""}`
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-300 hover:text-white cursor-pointer"
                          >
                            {copiedKey === `main-${selectedItem.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedKey === `main-${selectedItem.id}` ? "Copied" : "Copy"}</span>
                          </button>
                        </div>
                        <p className="text-xs text-zinc-200 whitespace-pre-line leading-relaxed">
                          {selectedItem.captionDraft}
                        </p>
                        {selectedItem.ctaText && (
                          <div className="text-[11px] text-zinc-400">CTA: {selectedItem.ctaText}</div>
                        )}
                      </div>
                    )}
                    {selectedItem.captionAlternatives && selectedItem.captionAlternatives.length > 0 && (
                      <div className="space-y-2">
                        {selectedItem.captionAlternatives.map((alt, idx) => (
                          <div
                            key={`${selectedItem.id}-alt-${idx}`}
                            className="rounded-lg border border-white/[0.06] bg-[#111115] px-3.5 py-2.5 flex items-start justify-between gap-3"
                          >
                            <p className="text-xs text-zinc-300 leading-relaxed">
                              <span className="font-mono text-[10px] text-zinc-500 mr-2">ALT {idx + 1}</span>
                              {alt}
                            </p>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`alt-${selectedItem.id}-${idx}`, alt)}
                              className="text-[11px] font-bold text-zinc-400 hover:text-white shrink-0 cursor-pointer"
                            >
                              {copiedKey === `alt-${selectedItem.id}-${idx}` ? "Copied" : "Copy"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* PANE B: SOCIAL PUBLISHING DESK & PLATFORM PREPARATION */}
              {detailTab === "publish" && (
                <div className="p-5 space-y-5">
                  {/* Platform Selector Buttons */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-zinc-200 block">
                      01. Choose Destination Platform
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          "instagram",
                          "facebook_page",
                          "facebook_profile",
                          "whatsapp_status",
                          "tiktok",
                          "x_twitter",
                          "youtube_community",
                          "other",
                        ] as ContentStudioPlatform[]
                      ).map((pid) => {
                        const pkg = selectedItem.platformPackages?.[pid];
                        const label =
                          pkg?.label || platforms.find((p) => p.id === pid)?.label || pid;
                        const active = deskPlatform === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => {
                              setDeskPlatform(pid);
                              setConfirmedPosted(false);
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? "bg-[#FF1E1E] text-white"
                                : "border border-white/[0.1] bg-[#111115] text-zinc-300 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activePlatformPackage && (
                    <>
                      {/* Format Check + Preview */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start pt-2 border-t border-white/[0.06]">
                        <div className="md:col-span-5 space-y-2">
                          <div className="text-xs font-bold text-zinc-200">
                            02. Platform Artwork ({activePlatformPackage.recommendedAspectRatio || "Unrendered"})
                          </div>
                          <div className="aspect-square rounded-lg border border-white/[0.08] bg-[#08080A] overflow-hidden flex items-center justify-center">
                            {deskMatchedAsset && assetUrls[deskMatchedAsset.id] ? (
                              <img
                                src={assetUrls[deskMatchedAsset.id]}
                                alt={`${selectedItem.title} for ${activePlatformPackage.label}`}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <div className="p-4 text-center text-xs text-zinc-500">
                                {selectedItem.assets.length === 0
                                  ? "No artwork delivered yet."
                                  : "Loading format preview…"}
                              </div>
                            )}
                          </div>
                          {deskMatchedAsset && (
                            <button
                              type="button"
                              disabled={downloadingAssetId === deskMatchedAsset.id}
                              onClick={() => void handleDownloadAsset(selectedItem, deskMatchedAsset)}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.15] bg-white/[0.06] px-3 py-2 text-xs font-bold text-white hover:bg-white/[0.12] cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {downloadingAssetId === deskMatchedAsset.id
                                  ? "Downloading…"
                                  : `Download ${deskMatchedAsset.aspectRatio} Artwork`}
                              </span>
                            </button>
                          )}
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {activePlatformPackage.formatGuidance}
                          </p>
                          {activePlatformPackage.missingFormatNotice && (
                            <p className="text-[11px] text-amber-300 leading-relaxed">
                              {activePlatformPackage.missingFormatNotice}
                            </p>
                          )}
                        </div>

                        {/* Tailored Platform Caption & Checklist */}
                        <div className="md:col-span-7 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-bold text-zinc-200">
                              03. {activePlatformPackage.label} Caption
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                              {activePlatformPackage.characterCount} / {activePlatformPackage.maxCaptionChars} chars
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            {activePlatformPackage.adaptationSummary}
                          </p>
                          <div className="rounded-lg border border-white/[0.08] bg-[#111115] p-3.5 space-y-2.5">
                            <p className="text-xs text-zinc-100 whitespace-pre-line leading-relaxed">
                              {activePlatformPackage.fullPostText}
                            </p>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopy(
                                    `plat-${selectedItem.id}-${deskPlatform}`,
                                    activePlatformPackage.fullPostText,
                                    `Copied ${activePlatformPackage.label} caption.`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-md bg-white text-black px-3 py-1.5 text-xs font-bold cursor-pointer"
                              >
                                {copiedKey === `plat-${selectedItem.id}-${deskPlatform}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {copiedKey === `plat-${selectedItem.id}-${deskPlatform}`
                                    ? "Copied"
                                    : `Copy ${activePlatformPackage.label} Text`}
                                </span>
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <div className="text-xs font-bold text-zinc-200">Manual Publishing Checklist</div>
                            <ol className="space-y-1 text-xs text-zinc-400 list-decimal list-inside leading-relaxed">
                              {activePlatformPackage.manualPublishingSteps.map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ol>
                          </div>
                        </div>
                      </div>

                      {/* 04. Explicit Manual Confirmation Form */}
                      <form
                        onSubmit={handleMarkPublished}
                        className="pt-4 border-t border-white/[0.08] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-white">
                            04. Explicitly Record Manual Post in KeedoHub
                          </div>
                          <span className="text-[11px] text-zinc-500">
                            Recorded strictly when you confirm it is live
                          </span>
                        </div>

                        {selectedItem.status !== "approved" &&
                        selectedItem.status !== "ready_to_publish" &&
                        selectedItem.status !== "published" ? (
                          <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Approve this item first before marking it posted (current state: {formatLifecycleLabel(selectedItem.status)}).
                            </span>
                            {selectedItem.status === "awaiting_artist_review" && (
                              <button
                                type="button"
                                onClick={() => void handleQuickApprove(selectedItem.id, true)}
                                className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                              >
                                Approve &amp; Ready Now
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <div className="sm:col-span-3">
                              <label className="text-[11px] text-zinc-400 block mb-1">Date Posted</label>
                              <input
                                type="date"
                                value={pubDate}
                                onChange={(e) => setPubDate(e.target.value)}
                                required
                                className="w-full rounded-lg border border-white/[0.12] bg-[#111115] px-2.5 py-2 text-xs text-white font-mono"
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <label className="text-[11px] text-zinc-400 block mb-1">
                                Post URL (optional)
                              </label>
                              <input
                                type="url"
                                value={pubUrl}
                                onChange={(e) => setPubUrl(e.target.value)}
                                placeholder="https://instagram.com/p/..."
                                className="w-full rounded-lg border border-white/[0.12] bg-[#111115] px-3 py-2 text-xs text-white"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className="text-[11px] text-zinc-400 block mb-1">Notes (optional)</label>
                              <input
                                type="text"
                                value={pubNotes}
                                onChange={(e) => setPubNotes(e.target.value)}
                                placeholder="Carousel feed post"
                                className="w-full rounded-lg border border-white/[0.12] bg-[#111115] px-3 py-2 text-xs text-white"
                              />
                            </div>
                            <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={confirmedPosted}
                                  onChange={(e) => setConfirmedPosted(e.target.checked)}
                                  className="h-3.5 w-3.5 rounded border-white/20 bg-[#111115] accent-emerald-500"
                                />
                                <span>
                                  I confirm I have manually posted this on {activePlatformPackage.label}
                                </span>
                              </label>
                              <button
                                type="submit"
                                disabled={markingPublished || !confirmedPosted}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {markingPublished
                                    ? "Recording…"
                                    : `Mark as Posted on ${activePlatformPackage.label}`}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}
                      </form>

                      {/* Official Integration Readiness Note */}
                      {readiness && (
                        <div className="rounded-lg border border-white/[0.06] bg-[#111115] p-3.5 flex items-start gap-2.5 text-xs text-zinc-400">
                          <ShieldCheck className="w-4 h-4 text-zinc-300 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <div className="font-semibold text-zinc-200">
                              Social Connections: Manual Workflow Active · OAuth Readiness Enabled
                            </div>
                            <p className="text-[11px] leading-relaxed">
                              Direct social publishing requires an official OAuth connection with encrypted tokens, explicit permission checks, token refresh, and media validation ({readiness.connectedAccounts.length} connected accounts). Manual publishing will always remain supported.
                            </p>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* PANE C: ORIGINAL REQUEST, BRIEF & COMPLETE AUDIT HISTORY */}
              {detailTab === "history" && (
                <div className="p-5 space-y-5 text-xs">
                  {/* Original Request & Brief */}
                  <div className="space-y-2">
                    <h4 className="font-bold uppercase tracking-wider text-zinc-300">
                      Original Request &amp; Creative Brief
                    </h4>
                    {selectedItem.sourceRequest ? (
                      <div className="rounded-lg border border-white/[0.07] bg-[#111115] p-3.5 space-y-2">
                        <div className="flex flex-wrap justify-between gap-2 text-[11px] font-mono text-zinc-400">
                          <span>Submitted {selectedItem.sourceRequest.createdAt.slice(0, 10)}</span>
                          <span>Goal: {selectedItem.objectiveLabel}</span>
                        </div>
                        <p className="text-zinc-200 leading-relaxed">
                          "{selectedItem.sourceRequest.artistPrompt}"
                        </p>
                        {selectedItem.creativeBrief && (
                          <div className="pt-2 border-t border-white/[0.06] space-y-1 text-zinc-400">
                            <div>
                              <span className="text-zinc-200 font-semibold">Brief Direction:</span>{" "}
                              {selectedItem.creativeBrief.visualDirection}
                            </div>
                            <div>
                              <span className="text-zinc-200 font-semibold">Recommended Format:</span>{" "}
                              {selectedItem.creativeBrief.recommendedFormat.replace(/_/g, " ")} ({selectedItem.creativeBrief.targetAspectRatio})
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-zinc-500">Created directly as an editorial library item.</p>
                    )}
                  </div>

                  {/* Publishing History */}
                  <div className="space-y-2">
                    <h4 className="font-bold uppercase tracking-wider text-zinc-300">
                      Publishing Records ({selectedItem.publications.length})
                    </h4>
                    {selectedItem.publications.length === 0 ? (
                      <p className="text-zinc-500">Not recorded as posted yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedItem.publications.map((pub) => (
                          <div
                            key={pub.id}
                            className="rounded-lg border border-white/[0.06] bg-[#111115] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="font-bold text-emerald-300">
                                {platforms.find((p) => p.id === pub.platform)?.label || pub.platform}
                                {pub.aspectRatio ? ` · ${pub.aspectRatio}` : ""}
                              </div>
                              {pub.notes && <div className="text-zinc-400">{pub.notes}</div>}
                            </div>
                            <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-400 tabular-nums">
                              <span>{pub.publishedAt.slice(0, 10)}</span>
                              {pub.postUrl && (
                                <a
                                  href={pub.postUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-zinc-200 hover:text-white"
                                >
                                  <span>Link</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Approval History */}
                  <div className="space-y-2">
                    <h4 className="font-bold uppercase tracking-wider text-zinc-300">
                      Approval History ({selectedItem.approvals.length})
                    </h4>
                    {selectedItem.approvals.length === 0 ? (
                      <p className="text-zinc-500">No approval decisions logged yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedItem.approvals.map((app) => (
                          <div
                            key={app.id}
                            className="rounded-lg border border-white/[0.06] bg-[#111115] px-3.5 py-2 flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold text-zinc-200 capitalize">
                                {app.decision.replace(/_/g, " ")}
                              </span>
                              {app.note && <span className="text-zinc-400 ml-2">— {app.note}</span>}
                            </div>
                            <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                              {app.decidedAt.slice(0, 10)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Revision History */}
                  <div className="space-y-2">
                    <h4 className="font-bold uppercase tracking-wider text-zinc-300">
                      Revision History ({selectedItem.revisions.length})
                    </h4>
                    {selectedItem.revisions.length === 0 ? (
                      <p className="text-zinc-500">No revisions requested.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedItem.revisions.map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-lg border border-white/[0.06] bg-[#111115] px-3.5 py-2 flex items-center justify-between gap-2"
                          >
                            <span className="text-zinc-200">{rev.message}</span>
                            <span className="font-mono text-[10px] uppercase text-zinc-400 shrink-0 tabular-nums">
                              {rev.status} · {rev.createdAt.slice(0, 10)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export default ArtistMyContentLibraryPanel;
