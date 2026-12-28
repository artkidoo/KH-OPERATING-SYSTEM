import React, { useEffect, useMemo, useState } from "react";
import { api } from "../../services/api";
import type {
  ContentStudioEnrichedContentItemDTO,
  ContentStudioPlatform,
  ContentStudioSocialConnectorReadiness,
  ContentStudioWorkflowInsights,
} from "../../types";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Info,
  Loader2,
  Send,
  ShieldAlert,
} from "lucide-react";

const ALL_PUBLISHING_PLATFORMS: Array<{ id: ContentStudioPlatform; label: string }> = [
  { id: "instagram", label: "Instagram" },
  { id: "facebook_page", label: "Facebook Page" },
  { id: "facebook_profile", label: "Facebook Profile" },
  { id: "whatsapp_status", label: "WhatsApp Status" },
  { id: "tiktok", label: "TikTok" },
  { id: "x_twitter", label: "X (Twitter)" },
  { id: "youtube_community", label: "YouTube Community" },
  { id: "other", label: "Other Channel" },
];

export function ArtistPublishingDeskPanel({
  workspaceId,
  canEdit,
  initialSelectedItemId,
  onNotify,
  onRefreshParent,
}: {
  workspaceId: string;
  canEdit: boolean;
  initialSelectedItemId?: string | null;
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
  onRefreshParent?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ContentStudioEnrichedContentItemDTO[]>([]);
  const [insights, setInsights] = useState<ContentStudioWorkflowInsights | null>(null);
  const [readiness, setReadiness] = useState<ContentStudioSocialConnectorReadiness | null>(null);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(initialSelectedItemId || null);
  const [activePlatform, setActivePlatform] = useState<ContentStudioPlatform>("instagram");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [postDate, setPostDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [postUrl, setPostUrl] = useState("");
  const [postNotes, setPostNotes] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);

  const loadDesk = async () => {
    setLoading(true);
    try {
      const res = await api.contentStudio.v2.listItems(workspaceId, {
        contextScope: "campaign_independent",
        sort: "updated_desc",
      });
      const publishable = (res.items || []).filter((item) =>
        ["approved", "ready_to_publish", "published"].includes(item.status)
      );
      setItems(publishable);
      setInsights(res.insights || null);
      setReadiness(res.publishingReadiness || null);
      setSelectedItemId((prev) => {
        if (initialSelectedItemId && publishable.some((i) => i.id === initialSelectedItemId)) {
          return initialSelectedItemId;
        }
        if (prev && publishable.some((i) => i.id === prev)) return prev;
        return publishable[0]?.id || null;
      });
    } catch (err: any) {
      onNotify(err?.message || "Failed to load Publishing Desk.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDesk();
  }, [workspaceId]);

  useEffect(() => {
    if (initialSelectedItemId && items.some((i) => i.id === initialSelectedItemId)) {
      setSelectedItemId(initialSelectedItemId);
    }
  }, [initialSelectedItemId, items]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) || items[0] || null,
    [items, selectedItemId]
  );

  useEffect(() => {
    if (selectedItem && selectedItem.targetPlatforms.length > 0) {
      if (!selectedItem.targetPlatforms.includes(activePlatform)) {
        setActivePlatform(selectedItem.targetPlatforms[0]);
      }
    }
  }, [selectedItem?.id]);

  const currentPkg = selectedItem?.platformPackages?.[activePlatform] || null;
  const recommendedAssetId = currentPkg?.recommendedAssetId || selectedItem?.assets?.[0]?.id || null;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!selectedItem || !recommendedAssetId) {
      setPreviewUrl(null);
      return;
    }
    api.contentStudio.v2
      .fetchPrivateAssetBlob(workspaceId, recommendedAssetId, false)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (active) setPreviewUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [workspaceId, selectedItem?.id, recommendedAssetId]);

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify("Platform caption copied to clipboard.", "success");
    } catch {
      onNotify("Copy failed — select and copy text manually.", "error");
    }
  };

  const handleDownloadAsset = async (assetId: string, ratioLabel?: string) => {
    setDownloadingAssetId(assetId);
    try {
      const blob = await api.contentStudio.v2.fetchPrivateAssetBlob(workspaceId, assetId, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(selectedItem?.title || "presence-post").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${(ratioLabel || "asset").replace(":", "x")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(
        "Graphic downloaded for manual posting. Downloading never marks an item as published.",
        "info"
      );
    } catch (err: any) {
      onNotify(err?.message || "Download failed.", "error");
    } finally {
      setDownloadingAssetId(null);
    }
  };

  const handleConfirmPublished = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !selectedItem) return;
    setConfirming(true);
    try {
      await api.contentStudio.v2.markPublished(workspaceId, selectedItem.id, {
        platform: activePlatform,
        publishedDate: postDate,
        assetId: recommendedAssetId || undefined,
        aspectRatio: currentPkg?.recommendedAspectRatio || selectedItem.aspectRatios[0],
        postUrl: postUrl.trim() || undefined,
        notes: postNotes.trim() || undefined,
      });
      setPostUrl("");
      setPostNotes("");
      onNotify(`Logged manual publication on ${currentPkg?.label || activePlatform}.`, "success");
      await loadDesk();
      onRefreshParent?.();
    } catch (err: any) {
      onNotify(err?.message || "Could not record manual publication.", "error");
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#1E1E26] bg-[#0B0B0E] p-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading Publishing Desk...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Honest Publishing Mode Banner */}
      <div className="rounded-xl border border-[#23232D] bg-[#0B0B0E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#16161C] border border-[#272732] flex items-center justify-center text-[#FF1E1E] shrink-0">
            <Send className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-white">
              <span>Manual Export &amp; Confirmation Workflow Active</span>
              <span className="text-zinc-500">·</span>
              <span className="text-zinc-400 font-normal">
                {readiness?.autoPublishAvailable
                  ? "Connected direct publishing available"
                  : "Direct Social Auto-Publish Not Connected"}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-1">
              Download format-verified exports and copy channel-tailored captions below. Downloading never auto-marks a post as published — confirm your live post explicitly to log publication history.
            </p>
          </div>
        </div>
        {insights && (
          <div className="flex items-center gap-4 text-xs tabular-nums shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-[#1E1E26]">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Ready Queue</div>
              <div className="font-bold text-white">{insights.unpublishedApprovedCount}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Confirmed Live</div>
              <div className="font-bold text-emerald-400">{insights.totalPublicationsCount}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">4-Wk Consistency</div>
              <div className="font-bold text-white">{insights.weeklyPostingConsistency.activeWeeksLast4}/4 wks</div>
            </div>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-[#1E1E26] bg-[#0B0B0E] p-8 text-center space-y-2">
          <p className="text-sm font-bold text-white">No approved deliverables ready in Publishing Desk yet</p>
          <p className="text-xs text-zinc-400 max-w-lg mx-auto">
            Review prepared drafts in Creative Lab and approve them to unlock channel-formatted exports across Instagram, TikTok, Facebook, WhatsApp Status, X, and YouTube Community.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Queue: Approved & Published Deliverables */}
          <div className="lg:col-span-4 space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 px-1">
              Publishable Deliverables ({items.length})
            </div>
            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
              {items.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const pubCount = item.publications?.length || 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItemId(item.id)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[#FF1E1E] bg-[#141419]"
                        : "border-[#1E1E26] bg-[#0B0B0E] hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-white line-clamp-1">{item.title}</span>
                      <span
                        className={`text-[10px] font-semibold shrink-0 ${
                          item.status === "published" ? "text-emerald-400" : "text-amber-300"
                        }`}
                      >
                        {item.status === "published"
                          ? `Logged (${pubCount})`
                          : item.status === "ready_to_publish"
                          ? "Ready"
                          : "Approved"}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                      {item.pillarLabel} · {item.availableRatios.join(", ") || "Text/Storyboard"}
                    </div>
                    {item.scheduledPublishDate && (
                      <div className="text-[10px] text-zinc-500 mt-1.5 flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3 h-3" />
                        <span>Target {item.scheduledPublishDate}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Package & Manual Confirmation Workspace */}
          {selectedItem && (
            <div className="lg:col-span-8 rounded-xl border border-[#1E1E26] bg-[#0B0B0E] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-[#1E1E26] pb-3">
                <div>
                  <h3 className="text-base font-bold text-white">{selectedItem.title}</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {selectedItem.pillarLabel}
                    {selectedItem.visualFamilyLabel ? ` · ${selectedItem.visualFamilyLabel}` : ""}
                  </p>
                </div>
                <span className="text-[11px] text-zinc-400 tabular-nums">
                  {selectedItem.assets.length} asset file{selectedItem.assets.length === 1 ? "" : "s"} ·{" "}
                  {selectedItem.publications.length} confirmed post{selectedItem.publications.length === 1 ? "" : "s"}
                </span>
              </div>

              {/* 8 Destination Channel Selector */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 mb-2">
                  Select Destination Channel (All 8 Supported)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_PUBLISHING_PLATFORMS.map((plat) => {
                    const active = activePlatform === plat.id;
                    const alreadyPosted = selectedItem.publications.some((p) => p.platform === plat.id);
                    const isTargeted = selectedItem.targetPlatforms.includes(plat.id);
                    return (
                      <button
                        key={plat.id}
                        type="button"
                        onClick={() => setActivePlatform(plat.id)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "bg-[#FF1E1E] border-[#FF1E1E] text-white"
                            : "bg-[#121218] border-[#24242F] text-zinc-300 hover:border-zinc-500"
                        }`}
                      >
                        {plat.label}
                        {alreadyPosted ? " · Posted" : isTargeted ? " · Target" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Channel Validation & Visual Preview */}
              {currentPkg && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-5 space-y-3">
                    <div className="rounded-lg border border-[#1E1E26] bg-[#070709] aspect-[4/5] flex items-center justify-center overflow-hidden">
                      {previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={selectedItem.title}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="p-4 text-center text-xs text-zinc-500">
                          {selectedItem.motionArtifactKind === "concept_storyboard"
                            ? "Motion Storyboard Concept — shoot & export clip for this channel"
                            : "No rendered image attached for preview"}
                        </div>
                      )}
                    </div>

                    {selectedItem.assets.length > 0 && (
                      <div className="space-y-1.5">
                        {selectedItem.assets.map((asset) => (
                          <button
                            key={asset.id}
                            type="button"
                            disabled={downloadingAssetId === asset.id}
                            onClick={() => handleDownloadAsset(asset.id, asset.aspectRatio)}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[#24242F] bg-[#121218] hover:border-zinc-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            <span className="tabular-nums">
                              Download {asset.aspectRatio} ({asset.width}×{asset.height})
                            </span>
                            {downloadingAssetId === asset.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-7 space-y-3">
                    {/* Format & Limit Readiness */}
                    <div
                      className={`rounded-lg border p-3 text-xs space-y-1 ${
                        currentPkg.hasIdealFormat && currentPkg.withinLimit
                          ? "border-emerald-900/50 bg-emerald-950/20 text-emerald-200"
                          : "border-amber-900/50 bg-amber-950/20 text-amber-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="flex items-center gap-1.5">
                          {currentPkg.hasIdealFormat && currentPkg.withinLimit ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          <span>{currentPkg.label} Format Check</span>
                        </span>
                        <span className="tabular-nums text-[11px]">
                          {currentPkg.characterCount}/{currentPkg.maxCaptionChars} chars
                        </span>
                      </div>
                      <p className="text-[11px] opacity-90">{currentPkg.formatGuidance}</p>
                      {currentPkg.missingFormatNotice && (
                        <p className="text-[11px] text-amber-300 font-semibold mt-1">
                          {currentPkg.missingFormatNotice}
                        </p>
                      )}
                    </div>

                    {/* Tailored Platform Post Text */}
                    <div className="rounded-lg border border-[#1E1E26] bg-[#101015] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
                          Prepared Post Copy ({currentPkg.label})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(currentPkg.fullPostText)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF4D4D] hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy Post Text</span>
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-zinc-200 leading-relaxed bg-[#08080B] border border-[#1E1E26] rounded p-2.5">
                        {currentPkg.fullPostText}
                      </pre>
                    </div>

                    {/* Manual Confirmation Form */}
                    {canEdit ? (
                      <form
                        onSubmit={handleConfirmPublished}
                        className="rounded-lg border border-[#1E1E26] bg-[#101015] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          <Info className="w-3.5 h-3.5 text-[#FF1E1E]" />
                          <span>Confirm Manual Post on {currentPkg.label}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                              Date Posted
                            </label>
                            <input
                              type="date"
                              value={postDate}
                              onChange={(e) => setPostDate(e.target.value)}
                              className="w-full rounded-md border border-[#24242F] bg-[#08080B] px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                              Live Post URL (Optional)
                            </label>
                            <input
                              type="url"
                              placeholder="https://..."
                              value={postUrl}
                              onChange={(e) => setPostUrl(e.target.value)}
                              className="w-full rounded-md border border-[#24242F] bg-[#08080B] px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                            Publishing Notes (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Posted to IG feed with Story reshare"
                            value={postNotes}
                            onChange={(e) => setPostNotes(e.target.value)}
                            className="w-full rounded-md border border-[#24242F] bg-[#08080B] px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={confirming}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-[#FF1E1E] hover:bg-[#e01919] px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                        >
                          {confirming ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Confirm &amp; Log Published</span>
                        </button>
                      </form>
                    ) : (
                      <div className="rounded-lg border border-[#24242F] bg-[#101015] p-3 text-xs text-zinc-400 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-zinc-500 shrink-0" />
                        <span>Viewers can inspect export packages; Editor role is required to confirm publications.</span>
                      </div>
                    )}

                    {/* Publication History */}
                    {selectedItem.publications.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
                          Confirmed Publication Log ({selectedItem.publications.length})
                        </div>
                        <div className="space-y-1.5">
                          {selectedItem.publications.map((pub) => (
                            <div
                              key={pub.id}
                              className="flex items-center justify-between gap-2 rounded-md border border-[#1E1E26] bg-[#0B0B0E] px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-white">{pub.platform}</span>
                                <span className="text-zinc-500"> · </span>
                                <span className="text-zinc-400 tabular-nums">
                                  {pub.publishedAt.slice(0, 10)}
                                </span>
                                {pub.notes && (
                                  <span className="text-zinc-400"> · {pub.notes}</span>
                                )}
                              </div>
                              {pub.postUrl && (
                                <a
                                  href={pub.postUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-[#FF4D4D] hover:underline shrink-0"
                                >
                                  <span>Link</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
