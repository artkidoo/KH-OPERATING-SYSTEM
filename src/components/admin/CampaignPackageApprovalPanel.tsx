import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  Film,
  Layers,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import {
  AdminProductionCampaignEntry,
  CampaignDeliverableItem,
  CampaignStageKey,
} from "../../types";

const STAGE_FILTERS: Array<{ key: "all" | CampaignStageKey; label: string }> = [
  { key: "all", label: "All Stages" },
  { key: "foundation", label: "1. Foundation" },
  { key: "pre_release", label: "2. Pre-release" },
  { key: "release_day", label: "3. Release Day" },
  { key: "post_release", label: "4. Post-release" },
];

function getPackageStatusBadge(status?: string): { label: string; cls: string } {
  switch (status) {
    case "delivered":
      return { label: "Delivered to Artist", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35" };
    case "approved_ready_to_deliver":
      return { label: "Approved · Ready to Deliver", cls: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35" };
    case "changes_requested":
      return { label: "Adjustments Requested", cls: "bg-orange-500/15 text-orange-300 border-orange-500/35" };
    case "pending_founder_review":
      return { label: "Pending Founder Review", cls: "bg-amber-500/15 text-amber-300 border-amber-500/35" };
    case "failed":
      return { label: "Assembly Failed", cls: "bg-red-500/15 text-red-300 border-red-500/35" };
    default:
      return { label: "Not Assembled", cls: "bg-zinc-800 text-zinc-400 border-zinc-700" };
  }
}

export function CampaignPackageApprovalPanel({
  onNotify,
  initialReleaseId,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  initialReleaseId?: string | null;
}) {
  const [entries, setEntries] = useState<AdminProductionCampaignEntry[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(initialReleaseId || null);
  const [stageFilter, setStageFilter] = useState<"all" | CampaignStageKey>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [assemblingId, setAssemblingId] = useState<string | null>(null);
  const [delivering, setDelivering] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);

  // Inline note / regeneration modals
  const [activeNoteTarget, setActiveNoteTarget] = useState<{
    key: string;
    mode: "adjust" | "regenerate";
  } | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [previewItem, setPreviewItem] = useState<CampaignDeliverableItem | null>(null);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.production.campaigns.list();
      setEntries(res.campaigns || []);
      setSummary(res.summary || null);
      if (!selectedReleaseId && res.campaigns?.length > 0) {
        setSelectedReleaseId(res.campaigns[0].releaseId);
      }
    } catch (err: any) {
      onNotify(err?.message || "Failed to load release campaign packages", "error");
    } finally {
      setLoading(false);
    }
  }, [onNotify, selectedReleaseId]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.releaseId === selectedReleaseId) || entries[0] || null,
    [entries, selectedReleaseId]
  );

  const pkg = selectedEntry?.campaignPackage || null;

  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [previewVariantId, setPreviewVariantId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (previewItem) {
      setPreviewVariantId(previewItem.platformVariants?.[0]?.id);
    }
  }, [previewItem]);

  const handleDownloadExport = async (
    item: CampaignDeliverableItem,
    format: "txt" | "json" | "png",
    variantId?: string
  ) => {
    if (!selectedEntry) return;
    const dlKey = `${item.key}_${format}_${variantId || "master"}`;
    setDownloadingKey(dlKey);
    try {
      await api.production.campaigns.downloadExport(selectedEntry.releaseId, item.key, format, variantId);
      onNotify(`Downloaded ${item.title} (${format.toUpperCase()}).`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to download deliverable export", "error");
    } finally {
      setDownloadingKey(null);
    }
  };

  const visibleDeliverables = useMemo(() => {
    if (!pkg?.deliverables) return [];
    return pkg.deliverables.filter((d) =>
      stageFilter === "all" ? true : d.stage === stageFilter
    );
  }, [pkg, stageFilter]);

  const handleAssemble = async (releaseId: string, forceRegenerate = false) => {
    setAssemblingId(releaseId);
    try {
      const res = await api.production.campaigns.assemble(releaseId, { forceRegenerate });
      onNotify(
        res.reused
          ? "Loaded existing 30-day campaign package."
          : `Assembled ${res.campaignPackage.deliverables.length}-deliverable 30-day campaign package for Founder review.`,
        "success"
      );
      await loadCampaigns();
      setSelectedReleaseId(releaseId);
    } catch (err: any) {
      onNotify(err?.message || "Failed to assemble campaign package", "error");
    } finally {
      setAssemblingId(null);
    }
  };

  const handleApproveOne = async (releaseId: string, key: string) => {
    setBusyKey(key);
    try {
      await api.production.campaigns.reviewDeliverable(releaseId, key, { action: "approve" });
      onNotify("Deliverable approved.", "success");
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Failed to approve deliverable", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitNoteAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry || !activeNoteTarget) return;
    if (activeNoteTarget.mode === "adjust" && !noteInput.trim()) return;
    setBusyKey(activeNoteTarget.key);
    try {
      await api.production.campaigns.reviewDeliverable(
        selectedEntry.releaseId,
        activeNoteTarget.key,
        {
          action: activeNoteTarget.mode === "adjust" ? "request_adjustment" : "regenerate",
          note: noteInput.trim() || undefined,
          directionOverride: activeNoteTarget.mode === "regenerate" ? noteInput.trim() : undefined,
        }
      );
      onNotify(
        activeNoteTarget.mode === "adjust"
          ? "Adjustment requested. Delivery remains gated until resolved."
          : "Deliverable regenerated with fresh PNG & updated copy.",
        "success"
      );
      setActiveNoteTarget(null);
      setNoteInput("");
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Action failed", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleApproveAll = async () => {
    if (!selectedEntry) return;
    setApprovingAll(true);
    try {
      const res = await api.production.campaigns.approveAll(selectedEntry.releaseId, false);
      if (res.remainingBlockedCount > 0) {
        onNotify(
          `Approved ${res.approvedNowCount} pending item(s). ${res.remainingBlockedCount} item(s) with requested adjustments still require regeneration or individual approval.`,
          "info"
        );
      } else {
        onNotify(
          `Approved all ${res.campaignPackage.deliverables.length} deliverables. Package is ready to deliver!`,
          "success"
        );
      }
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Approve all failed", "error");
    } finally {
      setApprovingAll(false);
    }
  };

  const handleDeliver = async () => {
    if (!selectedEntry) return;
    setDelivering(true);
    try {
      const res = await api.production.campaigns.deliver(selectedEntry.releaseId);
      onNotify(
        `Delivered campaign package to artist workspace (${res.createdAssetIds.length} Library assets + ${res.createdContentItemIds.length} scheduled Content Calendar posts).`,
        "success"
      );
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Delivery blocked until founder approval completes", "error");
    } finally {
      setDelivering(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Summary Strip */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-red-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Production Brain · 30-Day Campaign Packages (Founder Approval Gate)
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            AI &amp; deterministic templates assemble full 30-day multi-platform release packages. Nothing reaches an artist workspace until you approve and click Deliver.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
          {summary && (
            <>
              <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-300">
                Review: {summary.pendingFounderReview + summary.changesRequested}
              </span>
              <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-cyan-300">
                Ready: {summary.approvedReadyToDeliver}
              </span>
              <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                Delivered: {summary.delivered}
              </span>
              <span className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-400">
                Templates v{summary.templateLibraryVersion} ({summary.templatesCount})
              </span>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadCampaigns()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Two-Column Workbench */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left: Release Campaign Queue */}
        <div className="md:col-span-4 space-y-2 max-h-[780px] overflow-y-auto pr-1">
          {loading && entries.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-500">
              Loading release campaigns...
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-500">
              No active artist releases in workspace catalog yet.
            </div>
          ) : (
            entries.map((entry) => {
              const badge = getPackageStatusBadge(entry.campaignPackage?.status);
              const isSelected = selectedEntry?.releaseId === entry.releaseId;
              const qc = entry.campaignPackage?.qcSummary;
              return (
                <button
                  key={entry.releaseId}
                  type="button"
                  onClick={() => setSelectedReleaseId(entry.releaseId)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
                    isSelected
                      ? "border-red-500 bg-zinc-900"
                      : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{entry.releaseTitle}</p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {entry.artistName} · {entry.releaseType} · Drop {entry.releaseDate}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  {qc ? (
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-zinc-400">
                      <span>
                        {qc.approvedCount}/{qc.totalDeliverables} approved
                        {qc.adjustmentRequestedCount > 0 ? ` · ${qc.adjustmentRequestedCount} adjustments` : ""}
                      </span>
                      <span>DNA {entry.campaignPackage?.dnaCompletenessScore}%</span>
                    </div>
                  ) : (
                    <p className="text-[10px] text-zinc-500">
                      Eligible for automated 17-item campaign assembly
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Right: Single-Screen Founder Review Package */}
        <div className="md:col-span-8">
          {!selectedEntry ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-10 text-center text-xs text-zinc-500">
              Select a release from the left column to assemble or inspect its 30-day campaign package.
            </div>
          ) : !pkg ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-8 text-center space-y-4">
              <Layers className="w-8 h-8 text-red-400 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  No Campaign Package Assembled for &ldquo;{selectedEntry.releaseTitle}&rdquo;
                </h3>
                <p className="text-xs text-zinc-400 max-w-lg mx-auto">
                  Production Brain will synthesize Artist DNA, release metadata, and Creative Memory into a complete 30-day rollout (17 deliverables spanning Foundation, Pre-release, Release Day, and Post-release) for your approval.
                </p>
              </div>
              <button
                type="button"
                disabled={assemblingId === selectedEntry.releaseId || selectedEntry.releaseStatus === "cancelled"}
                onClick={() => void handleAssemble(selectedEntry.releaseId, false)}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Cpu className="w-4 h-4" />
                <span>
                  {assemblingId === selectedEntry.releaseId
                    ? "Assembling Campaign Package..."
                    : "Assemble 30-Day Campaign Package"}
                </span>
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
              {/* Package Control Header */}
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-zinc-800 pb-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-white">{pkg.releaseTitle}</h3>
                    <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getPackageStatusBadge(pkg.status).cls}`}>
                      {getPackageStatusBadge(pkg.status).label}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                      {pkg.earliestScheduledDate} → {pkg.latestScheduledDate} ({pkg.campaignSpanDays}d)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{pkg.contextBrief.summary}</p>
                  <p className="text-[11px] font-mono text-zinc-500">
                    {pkg.aiProvenance?.summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={assemblingId === selectedEntry.releaseId}
                    onClick={() => void handleAssemble(selectedEntry.releaseId, true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${assemblingId === selectedEntry.releaseId ? "animate-spin" : ""}`} />
                    <span>Rebuild All</span>
                  </button>
                  <button
                    type="button"
                    disabled={approvingAll || pkg.qcSummary.approvedCount === pkg.qcSummary.totalDeliverables}
                    onClick={() => void handleApproveAll()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{approvingAll ? "Approving..." : "Approve All Pending"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      delivering ||
                      pkg.qcSummary.approvedCount !== pkg.qcSummary.totalDeliverables
                    }
                    onClick={() => void handleDeliver()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {delivering
                        ? "Delivering..."
                        : pkg.status === "delivered"
                        ? "Re-Sync Delivery"
                        : "Deliver Package to Artist"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Readiness & Gate Notice */}
              {pkg.qcSummary.approvedCount !== pkg.qcSummary.totalDeliverables && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                    <span>
                      Artist delivery gated: {pkg.qcSummary.pendingApprovalCount} pending review
                      {pkg.qcSummary.adjustmentRequestedCount > 0
                        ? ` and ${pkg.qcSummary.adjustmentRequestedCount} adjustment(s) requiring regeneration`
                        : ""}
                      .
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums font-bold">
                    {pkg.qcSummary.approvedCount}/{pkg.qcSummary.totalDeliverables}
                  </span>
                </div>
              )}

              {pkg.honestReadinessNotes.length > 0 && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-3.5 py-2.5 text-[11px] text-zinc-400 space-y-1">
                  <p className="font-bold text-zinc-300">
                    Readiness &amp; DNA Context ({pkg.dnaCompletenessScore}% complete)
                  </p>
                  {pkg.honestReadinessNotes.map((note, idx) => (
                    <p key={idx}>• {note}</p>
                  ))}
                </div>
              )}

              {/* Visual Contact Sheet Strip (All Deliverables at a Glance) */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-zinc-200 uppercase tracking-wider font-mono">
                    Campaign Contact Sheet ({pkg.deliverables.length} Deliverables · Chronological)
                  </span>
                  <span className="text-zinc-400 font-mono">
                    Click any frame to inspect artboard, QC &amp; variants
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-9 gap-2">
                  {pkg.deliverables.map((d) => {
                    const ringCls =
                      d.approvalStatus === "approved"
                        ? "border-emerald-500/70"
                        : d.approvalStatus === "adjustment_requested"
                        ? "border-orange-500"
                        : "border-zinc-700 hover:border-red-400";
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setPreviewItem(d)}
                        title={`${d.offsetLabel} · ${d.title}`}
                        className={`group relative rounded-lg border ${ringCls} bg-black overflow-hidden text-left cursor-pointer`}
                      >
                        <div className="aspect-square w-full bg-zinc-950 flex items-center justify-center overflow-hidden">
                          <img
                            src={d.visualPreviewUrl}
                            alt={d.title}
                            className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="px-1.5 py-1 bg-zinc-950/95 border-t border-zinc-800 flex items-center justify-between gap-1 text-[9px] font-mono">
                          <span className="text-zinc-200 font-bold truncate">{d.offsetLabel}</span>
                          {!d.qcPassed ? (
                            <AlertTriangle className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                          ) : d.approvalStatus === "approved" ? (
                            <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stage Filter Bar */}
              <div className="flex flex-wrap items-center gap-1.5">
                {STAGE_FILTERS.map((st) => {
                  const stageCount =
                    st.key === "all"
                      ? pkg.deliverables.length
                      : pkg.deliverables.filter((d) => d.stage === st.key).length;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setStageFilter(st.key)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                        stageFilter === st.key
                          ? "bg-red-600 text-white"
                          : "border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {st.label} ({stageCount})
                    </button>
                  );
                })}
              </div>

              {/* Deliverable Cards Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                {visibleDeliverables.map((d) => {
                  const isBusy = busyKey === d.key;
                  const statusCls =
                    d.approvalStatus === "approved"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : d.approvalStatus === "adjustment_requested"
                      ? "bg-orange-500/15 text-orange-300 border-orange-500/35"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/35";
                  const statusText =
                    d.approvalStatus === "approved"
                      ? "Approved"
                      : d.approvalStatus === "adjustment_requested"
                      ? "Adjustment Needed"
                      : "Pending Review";

                  return (
                    <div
                      key={d.key}
                      className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(d)}
                            className="w-20 h-20 rounded-lg border border-zinc-700 bg-black overflow-hidden shrink-0 cursor-pointer hover:opacity-90"
                            title="Open large preview"
                          >
                            <img
                              src={d.visualPreviewUrl}
                              alt={d.title}
                              className="w-full h-full object-contain"
                            />
                          </button>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[10px] font-mono uppercase text-zinc-400">
                                {d.offsetLabel} · {d.scheduledDate} · v{d.versionNumber}
                              </span>
                              <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${statusCls}`}>
                                {statusText}
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-white leading-snug">{d.title}</h4>
                            <p className="text-[10px] font-mono text-cyan-300/90">
                              {d.deliveryNature === "storyboard_and_visual_frame" && (
                                <Film className="w-3 h-3 inline mr-1" />
                              )}
                              {d.provenanceLabel}
                            </p>
                            <p className="text-[10px] text-zinc-400">
                              {d.primaryDimensions.label} · {d.platformVariants.length} variant(s)
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-[11px] space-y-1">
                          <p className="font-semibold text-zinc-200">{d.headline}</p>
                          <p className="text-zinc-400 line-clamp-2">{d.caption}</p>
                          <p className="text-[10px] font-mono text-zinc-500 truncate">
                            {d.hashtags.join(" ")} · CTA: {d.cta}
                          </p>
                        </div>

                        {!d.qcPassed && (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200 space-y-0.5">
                            <p className="font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                              <span>QC Warning Flagged</span>
                            </p>
                            {(d.qcChecks || [])
                              .filter((q) => !q.passed)
                              .map((q) => (
                                <p key={q.id} className="text-[10px] text-amber-100/90">
                                  • {q.label}: {q.detail}
                                </p>
                              ))}
                          </div>
                        )}

                        {d.qcPassed && !pkg.coverAnchored && d.key === "cover_art_direction" && (
                          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-200">
                            No master release cover uploaded yet; geometric fallback used.
                          </p>
                        )}

                        {d.adjustmentReason && (
                          <p className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-orange-200">
                            Adjustment note: {d.adjustmentReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || d.approvalStatus === "approved"}
                            onClick={() => void handleApproveOne(selectedEntry.releaseId, d.key)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-40"
                          >
                            <Check className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setActiveNoteTarget({ key: d.key, mode: "adjust" });
                              setNoteInput(d.adjustmentReason || "");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Adjust</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setActiveNoteTarget({ key: d.key, mode: "regenerate" });
                              setNoteInput("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isBusy ? "animate-spin" : ""}`} />
                            <span>Regenerate</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(d)}
                            className="text-[11px] font-bold text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline Adjustment / Regenerate Direction Modal */}
      {activeNoteTarget && selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitNoteAction}
            className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-950 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {activeNoteTarget.mode === "adjust"
                  ? "Request Deliverable Adjustment"
                  : "Regenerate Deliverable"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveNoteTarget(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              {activeNoteTarget.mode === "adjust"
                ? "Specify what must change before approving. Delivery remains blocked until resolved."
                : "Optionally enter creative direction to stamp into the regenerated PNG and copy."}
            </p>
            <textarea
              rows={3}
              required={activeNoteTarget.mode === "adjust"}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={
                activeNoteTarget.mode === "adjust"
                  ? "e.g. Emphasize evening drop time and shorten caption CTA..."
                  : "Optional creative direction note (e.g. Highlight acoustic guitar bridge)..."
              }
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveNoteTarget(null)}
                className="rounded-xl border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === activeNoteTarget.key}
                className="rounded-xl bg-red-600 hover:bg-red-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {activeNoteTarget.mode === "adjust" ? "Save Adjustment Request" : "Regenerate Now"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Preview Modal */}
      {previewItem && selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase text-red-400 font-bold">
                  {previewItem.stageLabel} · {previewItem.offsetLabel} · {previewItem.scheduledDate}
                </p>
                <h3 className="text-base font-bold text-white">{previewItem.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-black p-3 flex justify-center">
              <img
                src={previewItem.visualPreviewUrl}
                alt={previewItem.title}
                className="max-h-96 object-contain rounded"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-1.5">
                <p className="font-bold text-white">Copy &amp; Smart Link</p>
                <p className="text-zinc-300">{previewItem.caption}</p>
                <p className="font-mono text-[11px] text-zinc-400">{previewItem.hashtags.join(" ")}</p>
                <p className="font-mono text-[11px] text-cyan-300">CTA: {previewItem.cta}</p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-1.5">
                <p className="font-bold text-white">QC Checks &amp; Platform Variants</p>
                {(previewItem.qcChecks || []).map((qc) => (
                  <p key={qc.id} className="text-[11px] text-zinc-300 flex items-center gap-1.5">
                    <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${qc.passed ? "text-emerald-400" : "text-amber-400"}`} />
                    <span>{qc.label} — <span className="text-zinc-400">{qc.detail}</span></span>
                  </p>
                ))}
                {previewItem.platformVariants.length > 0 && (
                  <div className="pt-2 border-t border-zinc-800 flex flex-wrap gap-1.5">
                    {previewItem.platformVariants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setPreviewVariantId(v.id)}
                        className={`rounded-md px-2 py-1 text-[10px] font-bold cursor-pointer ${
                          previewVariantId === v.id
                            ? "bg-red-600 text-white"
                            : "border border-zinc-700 bg-zinc-950 text-zinc-300"
                        }`}
                      >
                        {v.platform} · {v.width}×{v.height}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {previewItem.storyboard && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2 text-xs">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    Video Storyboard ({previewItem.storyboard.durationSeconds}s · Hook: {previewItem.storyboard.hookWindow})
                  </span>
                </p>
                <div className="space-y-1.5">
                  {previewItem.storyboard.shots.map((s, idx) => (
                    <div key={idx} className="rounded-lg bg-zinc-950 p-2 border border-zinc-800 text-[11px] text-zinc-300">
                      <span className="font-mono text-red-400 mr-2">[{s.timecode}]</span>
                      <span>{s.visualAction}</span>
                      <span className="block text-[10px] text-zinc-500 mt-0.5">
                        Text: &ldquo;{s.textOverlay}&rdquo; · Audio: {s.audioCue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={previewItem.visualPreviewUrl}
                  download={`${previewItem.key}_v${previewItem.versionNumber}.png`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Master PNG</span>
                </a>
                {previewVariantId && (
                  <button
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => void handleDownloadExport(previewItem, "png", previewVariantId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-cyan-200 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Variant PNG</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadExport(previewItem, "txt")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-50"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Brief (.txt)</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadExport(previewItem, "json")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-300 cursor-pointer disabled:opacity-50"
                >
                  <span>Spec (.json)</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-xl bg-red-600 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
