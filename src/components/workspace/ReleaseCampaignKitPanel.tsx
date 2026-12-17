import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Film,
  Layers,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import {
  CampaignDeliverableItem,
  CampaignStageKey,
  Release,
  ReleaseCampaignPackage,
} from "../../types";

const STAGE_TABS: Array<{ key: "all" | CampaignStageKey; label: string }> = [
  { key: "all", label: "All Stages" },
  { key: "foundation", label: "Foundation" },
  { key: "pre_release", label: "Pre-release" },
  { key: "release_day", label: "Release Day" },
  { key: "post_release", label: "Post-release" },
];

export function ReleaseCampaignKitPanel({
  workspaceId,
  release,
  onNotify,
  onUpdated,
}: {
  workspaceId: string;
  release: Release;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onUpdated?: () => Promise<void> | void;
}) {
  const [pkg, setPkg] = useState<ReleaseCampaignPackage | null>(
    release.campaignPackage || null
  );
  const [loading, setLoading] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [stageFilter, setStageFilter] = useState<"all" | CampaignStageKey>("all");
  const [viewMode, setViewMode] = useState<"kit" | "calendar">("kit");
  const [selectedVariantByKey, setSelectedVariantByKey] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<CampaignDeliverableItem | null>(null);

  const loadCampaignKit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.releases.getCampaignKit(workspaceId, release.id);
      setPkg(res.campaignPackage || null);
    } catch {
      /* retain release snapshot */
    } finally {
      setLoading(false);
    }
  }, [workspaceId, release.id]);

  useEffect(() => {
    void loadCampaignKit();
  }, [loadCampaignKit]);

  const handleRequestKit = async () => {
    setRequesting(true);
    try {
      const res = await api.releases.requestCampaignKit(workspaceId, release.id);
      setPkg(res.campaignPackage);
      onNotify(
        res.campaignPackage?.delivered
          ? "30-day Campaign Kit ready."
          : "30-day Campaign Kit assembled cleanly and queued for Founder review & delivery.",
        "success"
      );
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Unable to request 30-day campaign kit", "error");
    } finally {
      setRequesting(false);
    }
  };

  const handleCopy = async (text: string, label: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      onNotify(`${label} copied.`, "success");
    } catch {
      onNotify("Copy unavailable in browser context.", "error");
    }
  };

  const handleShare = async (item: CampaignDeliverableItem) => {
    const shareText = `${item.headline}\n${item.caption}\n${item.hashtags.join(" ")}\n${item.smartLinkUrl}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${release.title} — ${item.title}`,
          text: shareText,
          url: item.smartLinkUrl,
        });
        return;
      } catch {
        /* fallback to clipboard */
      }
    }
    await handleCopy(shareText, "Share pack (caption + smart link)", `share_${item.key}`);
  };

  const handleStatusChange = async (
    key: string,
    artistStatus: "not_started" | "in_progress" | "posted"
  ) => {
    setUpdatingKey(key);
    try {
      const res = await api.releases.updateCampaignProgress(workspaceId, release.id, key, {
        artistStatus,
      });
      setPkg(res.campaignPackage);
      onNotify(`Marked campaign step as ${artistStatus.replace(/_/g, " ")}.`, "success");
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Failed to update progress", "error");
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleDownloadExport = async (
    item: CampaignDeliverableItem,
    format: "txt" | "json" | "png",
    variantId?: string
  ) => {
    const busyId = `${item.key}_${format}_${variantId || "master"}`;
    setDownloadingKey(busyId);
    try {
      await api.releases.downloadCampaignExport(workspaceId, release.id, item.key, format, variantId);
      onNotify(`Downloaded ${item.title} (${format.toUpperCase()}).`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to download campaign asset", "error");
    } finally {
      setDownloadingKey(null);
    }
  };

  const deliverables = useMemo(() => {
    if (!pkg?.deliverables) return [];
    const filtered = pkg.deliverables.filter((d) =>
      stageFilter === "all" ? true : d.stage === stageFilter
    );
    return [...filtered].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  }, [pkg, stageFilter]);

  const postedCount = useMemo(
    () => (pkg?.deliverables || []).filter((d) => d.artistStatus === "posted").length,
    [pkg]
  );

  // State A: Not yet assembled
  if (!pkg) {
    return (
      <div className="bento-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>30-Day Release Campaign Kit</span>
            </div>
            <h3 className="text-base font-bold text-[var(--bento-text)]">
              Assemble Your Complete 4-Stage Rollout Campaign
            </h3>
            <p className="text-xs text-[var(--bento-muted)] max-w-2xl">
              Generate a coordinated 35-day promotional kit anchored to &ldquo;{release.title}&rdquo;: 17 studio graphics, press &amp; curator dossiers, ready-to-post captions, hashtags, video storyboards, and a scheduled calendar — reviewed by KeedoHub before delivery.
            </p>
          </div>
          <button
            type="button"
            disabled={requesting || loading || release.status === "cancelled"}
            onClick={() => void handleRequestKit()}
            className="shrink-0 min-h-10 inline-flex items-center gap-2 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            <Layers className="w-4 h-4" />
            <span>{requesting ? "Assembling Kit..." : "Build 30-Day Campaign Kit"}</span>
          </button>
        </div>
      </div>
    );
  }

  // State B: Assembled & awaiting Founder approval
  if (!pkg.delivered || pkg.status !== "delivered") {
    return (
      <div className="bento-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase text-amber-400">
              <Clock className="w-3.5 h-3.5" />
              <span>Campaign Package In Founder Review</span>
            </div>
            <h3 className="text-base font-bold text-[var(--bento-text)]">
              {pkg.qcSummary.totalDeliverables}-Item Rollout Kit Assembled ({pkg.earliestScheduledDate} → {pkg.latestScheduledDate})
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">
              {pkg.statusMessage}
            </p>
          </div>
          <div className="text-right font-mono text-xs tabular-nums">
            <p className="font-bold text-[var(--bento-text)]">
              {pkg.qcSummary.approvedCount} / {pkg.qcSummary.totalDeliverables} Approved
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              DNA Readiness {pkg.dnaCompletenessScore}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {pkg.stageBreakdown.map((st) => (
            <div
              key={st.stage}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1"
            >
              <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                {st.windowLabel}
              </p>
              <p className="text-xs font-bold text-[var(--bento-text)]">{st.label}</p>
              <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                {st.approvedCount}/{st.totalCount} reviewed
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // State C: Delivered Campaign Kit & Interactive 30-Day Calendar
  const totalCount = pkg.deliverables.length;
  const pct = totalCount > 0 ? Math.round((postedCount / totalCount) * 100) : 0;

  return (
    <div className="bento-card p-5 space-y-5">
      {/* Header & Execution Progress */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Founder-Approved 30-Day Campaign Kit · Delivered</span>
          </div>
          <h3 className="text-lg font-bold text-[var(--bento-text)]">
            {release.title} — Rollout Kit &amp; 30-Day Posting Calendar
          </h3>
          <p className="text-xs text-[var(--bento-muted)]">
            {pkg.earliestScheduledDate} → {pkg.latestScheduledDate} ({pkg.campaignSpanDays}-day schedule) · {postedCount} of {totalCount} items posted ({pct}%)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("kit")}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
              viewMode === "kit"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
            }`}
          >
            <Layers className="w-3.5 h-3.5 inline mr-1" />
            Campaign Kit ({totalCount})
          </button>
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
              viewMode === "calendar"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
            }`}
          >
            <Calendar className="w-3.5 h-3.5 inline mr-1" />
            30-Day Calendar
          </button>
        </div>
      </div>

      {/* Stage Breakdown Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {pkg.stageBreakdown.map((st) => (
          <button
            key={st.stage}
            type="button"
            onClick={() => setStageFilter(stageFilter === st.stage ? "all" : st.stage)}
            className={`rounded-xl border p-3 text-left transition-colors cursor-pointer space-y-1 ${
              stageFilter === st.stage
                ? "border-[var(--accent-color)] bg-[var(--bento-elevated)]"
                : "border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
              <span className="font-bold text-[var(--accent-pill-text)]">{st.windowLabel}</span>
              <span className="text-[var(--bento-muted)] tabular-nums">
                {st.postedCount}/{st.totalCount} posted
              </span>
            </div>
            <p className="text-xs font-bold text-[var(--bento-text)]">{st.label}</p>
          </button>
        ))}
      </div>

      {/* Stage Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STAGE_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setStageFilter(t.key)}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
              stageFilter === t.key
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Calendar Table View */}
      {viewMode === "calendar" ? (
        <div className="space-y-2">
          {deliverables.map((d) => (
            <div
              key={d.key}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={d.visualPreviewUrl}
                  alt={d.title}
                  className="w-12 h-12 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono tabular-nums">
                    <span className="font-bold text-[var(--accent-pill-text)]">{d.scheduledDate}</span>
                    <span className="text-[var(--bento-subtle)]">· {d.offsetLabel}</span>
                    <span className="text-[var(--bento-muted)]">· {d.stageLabel}</span>
                  </div>
                  <p className="text-xs font-bold text-[var(--bento-text)] truncate">{d.title}</p>
                  <p className="text-[11px] text-[var(--bento-muted)] truncate">
                    {d.platformVariants.map((v) => v.platform).join(", ")} · {d.cta}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  disabled={updatingKey === d.key}
                  value={d.artistStatus}
                  onChange={(e) =>
                    void handleStatusChange(
                      d.key,
                      e.target.value as "not_started" | "in_progress" | "posted"
                    )
                  }
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-text)]"
                >
                  <option value="not_started">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="posted">Posted</option>
                </select>
                <button
                  type="button"
                  onClick={() => setPreviewItem(d)}
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                >
                  Open
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Full Campaign Kit Cards */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {deliverables.map((d) => {
            const activeVarId = selectedVariantByKey[d.key] || d.platformVariants[0]?.id;
            const activeVariant =
              d.platformVariants.find((v) => v.id === activeVarId) || d.platformVariants[0];

            return (
              <div
                key={d.key}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-3">
                  {/* Top Row: Thumbnail + Title + Progress */}
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(d)}
                      className="w-20 h-20 rounded-xl border border-[var(--bento-border)] bg-[#141418] overflow-hidden shrink-0 cursor-pointer"
                      title="Inspect full graphic & specs"
                    >
                      <img
                        src={d.visualPreviewUrl}
                        alt={d.title}
                        className="w-full h-full object-contain"
                      />
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[10px] font-mono font-bold uppercase text-[var(--accent-pill-text)] tabular-nums">
                          {d.offsetLabel} · {d.scheduledDate}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            d.artistStatus === "posted"
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/35"
                              : d.artistStatus === "in_progress"
                              ? "bg-amber-500/15 text-amber-400 border-amber-500/35"
                              : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]"
                          }`}
                        >
                          {d.artistStatus.replace(/_/g, " ")}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[var(--bento-text)] leading-snug">
                        {d.title}
                      </h4>
                      <p className="text-[11px] text-[var(--bento-muted)]">
                        {d.deliveryNature === "storyboard_and_visual_frame" && (
                          <Film className="w-3 h-3 inline mr-1 text-cyan-400" />
                        )}
                        {d.provenanceLabel}
                      </p>
                    </div>
                  </div>

                  {/* Platform Format Variant Selector */}
                  {d.platformVariants.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        {d.platformVariants.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() =>
                              setSelectedVariantByKey((prev) => ({ ...prev, [d.key]: v.id }))
                            }
                            className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                              activeVariant?.id === v.id
                                ? "bg-theme-accent text-white"
                                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                            }`}
                          >
                            {v.platform} · {v.aspectRatio}
                          </button>
                        ))}
                      </div>
                      {activeVariant && (
                        <p className="text-[11px] text-[var(--bento-muted)] font-mono">
                          {activeVariant.placement} ({activeVariant.width}×{activeVariant.height}) — {activeVariant.notes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Copy Block with 1-click Copy Buttons */}
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 space-y-2 text-xs">
                    <p className="font-bold text-[var(--bento-text)]">{d.headline}</p>
                    <p className="text-[var(--bento-muted)] leading-relaxed">{d.caption}</p>
                    <p className="font-mono text-[10px] text-[var(--bento-subtle)]">
                      {d.hashtags.join(" ")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleCopy(d.caption, "Caption", `cap_${d.key}`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        {copiedId === `cap_${d.key}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copy Caption</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(d.hashtags.join(" "), "Hashtags", `tag_${d.key}`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        {copiedId === `tag_${d.key}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copy Hashtags</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(d.smartLinkUrl, "Smart link", `lnk_${d.key}`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        {copiedId === `lnk_${d.key}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Smart Link</span>
                      </button>
                    </div>
                  </div>

                  {/* Video Storyboard Indicator */}
                  {d.storyboard && (
                    <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-2.5 text-[11px] space-y-1">
                      <p className="font-bold text-cyan-300 flex items-center gap-1.5">
                        <Film className="w-3.5 h-3.5" />
                        <span>
                          Video Storyboard ({d.storyboard.durationSeconds}s) · Visual Cover Frame Included
                        </span>
                      </p>
                      <p className="text-[var(--bento-muted)]">{d.storyboard.hookWindow}</p>
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--bento-border)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(downloadingKey)}
                      onClick={() => void handleDownloadExport(d, "png", activeVariant?.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      <span>
                        {activeVariant ? `PNG (${activeVariant.aspectRatio})` : "PNG"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(downloadingKey)}
                      onClick={() => void handleDownloadExport(d, "txt")}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                    >
                      <FileText className="w-3 h-3" />
                      <span>Brief (.txt)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShare(d)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={updatingKey === d.key}
                    onClick={() =>
                      void handleStatusChange(
                        d.key,
                        d.artistStatus === "posted" ? "not_started" : "posted"
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                      d.artistStatus === "posted"
                        ? "bg-emerald-600 text-white"
                        : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{d.artistStatus === "posted" ? "Posted" : "Mark Posted"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                  {previewItem.stageLabel} · {previewItem.offsetLabel} · {previewItem.scheduledDate}
                </p>
                <h3 className="text-base font-bold text-[var(--bento-text)]">{previewItem.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[var(--bento-border)] bg-black p-3 flex justify-center">
              <img
                src={previewItem.visualPreviewUrl}
                alt={previewItem.title}
                className="max-h-80 object-contain rounded"
              />
            </div>

            {previewItem.platformVariants.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[var(--bento-text)]">
                  Platform Export Formats
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {previewItem.platformVariants.map((v) => {
                    const selectedId =
                      selectedVariantByKey[previewItem.key] || previewItem.platformVariants[0]?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() =>
                          setSelectedVariantByKey((prev) => ({
                            ...prev,
                            [previewItem.key]: v.id,
                          }))
                        }
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                          selectedId === v.id
                            ? "bg-theme-accent text-white"
                            : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                        }`}
                      >
                        {v.platform} · {v.width}×{v.height}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {previewItem.storyboard && (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2 text-xs">
                <p className="font-bold text-[var(--bento-text)]">
                  Shot-by-Shot Storyboard ({previewItem.storyboard.durationSeconds}s)
                </p>
                {previewItem.storyboard.shots.map((s, idx) => (
                  <div key={idx} className="text-[11px] text-[var(--bento-muted)]">
                    <span className="font-mono font-bold text-[var(--accent-pill-text)] mr-1.5">
                      [{s.timecode}]
                    </span>
                    <span>{s.visualAction} — </span>
                    <span className="italic">&ldquo;{s.textOverlay}&rdquo;</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() =>
                    void handleDownloadExport(
                      previewItem,
                      "png",
                      selectedVariantByKey[previewItem.key] || previewItem.platformVariants[0]?.id
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Variant PNG</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadExport(previewItem, "txt")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Brief (.txt)</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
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
