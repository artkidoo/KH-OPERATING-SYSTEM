import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { CoverArtBrainPanel } from "./CoverArtBrainPanel";
import { MotionLyricsBrainPanel } from "./MotionLyricsBrainPanel";
import type {
  ArtistContentApprovalRecord,
  ArtistContentAssetPublicDTO,
  ArtistContentItemPublicDTO,
  ArtistContentPublicationRecord,
  ArtistContentRequestPublicDTO,
  ArtistContentRevisionRecord,
  ArtistContentStudioAspectRatio,
  ContentStudioGoal,
  ContentStudioPillarId,
  ContentStudioPillarMeta,
  ContentStudioPlatform,
  ContentStudioPlatformMeta,
  ContentStudioVisualFamily,
  ContentStudioVisualFamilyMeta,
  PresenceQualityGateReport,
} from "../../types";

type EnrichedContentItem = ArtistContentItemPublicDTO & {
  assets: ArtistContentAssetPublicDTO[];
  revisions: ArtistContentRevisionRecord[];
  approvals: ArtistContentApprovalRecord[];
  publications: ArtistContentPublicationRecord[];
};

const QUICK_PROMPTS = [
  "Create five professional posts for my social media this week.",
  "Help me introduce myself to new listeners.",
  "Help me bring attention back to my older songs.",
  "Create a storytelling series about my musical journey.",
  "I want to reconnect with my audience.",
  "Help me build a recognisable artist identity online.",
];

const ASPECT_OPTIONS: ArtistContentStudioAspectRatio[] = ["4:5", "1:1", "9:16"];

function statusLabel(status: string): string {
  switch (status) {
    case "submitted":
      return "Submitted";
    case "in_production":
      return "In Production";
    case "awaiting_artist_review":
      return "Ready for Your Review";
    case "revision_requested":
      return "Changes Requested";
    case "approved":
      return "Approved";
    case "ready_to_publish":
      return "Ready to Post";
    case "published":
      return "Posted";
    case "completed":
      return "Delivered";
    case "archived":
      return "Closed";
    default:
      return status;
  }
}

function statusToneClass(status: string): string {
  if (status === "awaiting_artist_review") return "text-amber-300";
  if (status === "approved" || status === "ready_to_publish" || status === "published" || status === "completed") {
    return "text-emerald-400";
  }
  if (status === "revision_requested") return "text-sky-300";
  if (status === "archived") return "text-zinc-500";
  return "text-zinc-300";
}

export function ArtistContentProducerPanel({
  onNotify,
  onPendingCountChange,
  onOpenPublishingDesk,
  onRefreshOverview,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onPendingCountChange?: (count: number) => void;
  onOpenPublishingDesk?: (itemId?: string) => void;
  onRefreshOverview?: () => void;
}) {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.id;

  const [labSection, setLabSection] = useState<"deliverables" | "motion_lyrics" | "cover_visual">("deliverables");
  const [qualityReports, setQualityReports] = useState<Record<string, PresenceQualityGateReport>>({});
  const [qualityExpanded, setQualityExpanded] = useState<Record<string, boolean>>({});
  const [loadingQualityId, setLoadingQualityId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [pillars, setPillars] = useState<ContentStudioPillarMeta[]>([]);
  const [visualFamilies, setVisualFamilies] = useState<ContentStudioVisualFamilyMeta[]>([]);
  const [platforms, setPlatforms] = useState<ContentStudioPlatformMeta[]>([]);
  const [goals, setGoals] = useState<Array<{ id: ContentStudioGoal; label: string }>>([]);
  const [approvedPhotos, setApprovedPhotos] = useState<
    Array<{ id: string; title: string; category: string; source: string }>
  >([]);
  const [creativeIdentityStatus, setCreativeIdentityStatus] = useState<
    "approved" | "pending_identity" | "dna_fallback"
  >("pending_identity");
  const [creativeIdentityVersion, setCreativeIdentityVersion] = useState<number | null>(null);

  const [requests, setRequests] = useState<ArtistContentRequestPublicDTO[]>([]);
  const [items, setItems] = useState<EnrichedContentItem[]>([]);

  // Composer state
  const [promptText, setPromptText] = useState("");
  const [titleText, setTitleText] = useState("");
  const [goal, setGoal] = useState<ContentStudioGoal>("stay_visible");
  const [pillarId, setPillarId] = useState<ContentStudioPillarId | "">("");
  const [visualFamily, setVisualFamily] = useState<ContentStudioVisualFamily | "">("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<ContentStudioPlatform[]>(["instagram"]);
  const [selectedRatios, setSelectedRatios] = useState<ArtistContentStudioAspectRatio[]>(["4:5"]);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [likenessConsentGranted, setLikenessConsentGranted] = useState(false);

  // Brief clarification / expansion
  const [expandedRequestIds, setExpandedRequestIds] = useState<Record<string, boolean>>({});
  const [clarifyInputs, setClarifyInputs] = useState<Record<string, string>>({});
  const [updatingBriefId, setUpdatingBriefId] = useState<string | null>(null);

  // Review & Deliverable controls
  const [reviewOpenMode, setReviewOpenMode] = useState<Record<string, "revision" | "reject" | null>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);
  const [markingPublishedId, setMarkingPublishedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Private image blob cache
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const assetUrlsRef = useRef<Record<string, string>>({});
  const assetRequestedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      Object.values(assetUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      assetUrlsRef.current = {};
    };
  }, []);

  const loadAll = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const [foundationRes, reqRes, itemsRes] = await Promise.all([
        api.contentStudio.planner.getFoundation(workspaceId),
        api.contentStudio.producer.listRequests(workspaceId),
        api.contentStudio.producer.listItems(workspaceId),
      ]);
      setPillars(foundationRes.pillars || []);
      setVisualFamilies(foundationRes.visualFamilies || []);
      setPlatforms(foundationRes.platforms || []);
      setGoals(foundationRes.goals || []);
      setApprovedPhotos(foundationRes.approvedPhotos || []);
      setCreativeIdentityStatus(foundationRes.creativeIdentityStatus || "pending_identity");
      setCreativeIdentityVersion(foundationRes.creativeIdentityVersionNumber ?? null);
      setRequests(reqRes.requests || []);
      const loadedItems = itemsRes.items || [];
      setItems(loadedItems);

      if (onPendingCountChange) {
        const actionable =
          (reqRes.requests || []).filter((r) => r.status !== "completed" && r.status !== "archived").length +
          loadedItems.filter((i) => i.status === "awaiting_artist_review").length;
        onPendingCountChange(actionable);
      }
    } catch (err: any) {
      const msg = err?.message || "Could not load Studio requests and drafts.";
      setError(msg);
      onNotify(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, onNotify, onPendingCountChange]);

  useEffect(() => {
    Object.values(assetUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    assetUrlsRef.current = {};
    assetRequestedRef.current.clear();
    setAssetUrls({});
    void loadAll();
  }, [workspaceId, loadAll]);

  // Authenticated private image preview fetch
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
      pending.map(async (a) => {
        try {
          const blob = await api.contentStudio.producer.fetchPrivateAssetBlob(workspaceId, a.id, false);
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          assetUrlsRef.current[a.id] = url;
          setAssetUrls((prev) => ({ ...prev, [a.id]: url }));
        } catch {
          /* ignore preview load errors cleanly */
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [workspaceId, items]);

  const togglePlatform = (platId: ContentStudioPlatform) => {
    setSelectedPlatforms((prev) =>
      prev.includes(platId)
        ? prev.length > 1
          ? prev.filter((p) => p !== platId)
          : prev
        : [...prev, platId]
    );
  };

  const toggleRatio = (ratio: ArtistContentStudioAspectRatio) => {
    setSelectedRatios((prev) =>
      prev.includes(ratio)
        ? prev.length > 1
          ? prev.filter((r) => r !== ratio)
          : prev
        : [...prev, ratio]
    );
  };

  const togglePhoto = (photoId: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    const cleanPrompt = promptText.trim();
    if (cleanPrompt.length < 8) {
      onNotify("Describe what you want to create (at least 8 characters).", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.contentStudio.producer.createRequest(workspaceId, {
        title: titleText.trim() || undefined,
        artistPrompt: cleanPrompt,
        goal,
        pillarId: pillarId || undefined,
        visualFamilyPreference: visualFamily || undefined,
        targetPlatforms: selectedPlatforms,
        preferredAspectRatios: selectedRatios,
        approvedPhotoAssetIds: likenessConsentGranted ? selectedPhotoIds : [],
        likenessConsentGranted,
        clientRequestId: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      });
      setRequests((prev) => [res.request, ...prev.filter((r) => r.id !== res.request.id)]);
      setExpandedRequestIds((prev) => ({ ...prev, [res.request.id]: true }));
      setPromptText("");
      setTitleText("");
      onNotify("Content request submitted and structured creative brief created.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not submit content request.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateBriefWithContext = async (requestId: string) => {
    if (!workspaceId) return;
    const extra = (clarifyInputs[requestId] || "").trim();
    if (extra.length < 3) {
      onNotify("Add a quick detail or song title first.", "info");
      return;
    }
    setUpdatingBriefId(requestId);
    try {
      const res = await api.contentStudio.producer.regenerateBrief(workspaceId, requestId, {
        additionalContext: extra,
        artistMaterialsSummary: extra,
      });
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request : r)));
      setClarifyInputs((prev) => ({ ...prev, [requestId]: "" }));
      onNotify("Updated creative brief with your details.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not update creative brief.", "error");
    } finally {
      setUpdatingBriefId(null);
    }
  };

  const handleInspectQualityGate = async (itemId: string) => {
    if (!workspaceId) return;
    if (qualityReports[itemId]) {
      setQualityExpanded((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
      return;
    }
    setLoadingQualityId(itemId);
    try {
      const res = await api.contentStudio.v2.getItemQualityGate(workspaceId, itemId);
      if (res.qualityGate) {
        setQualityReports((prev) => ({ ...prev, [itemId]: res.qualityGate }));
        setQualityExpanded((prev) => ({ ...prev, [itemId]: true }));
      }
    } catch (err: any) {
      onNotify(err?.message || "Could not inspect 10-point quality gate.", "error");
    } finally {
      setLoadingQualityId(null);
    }
  };

  const handleReviewItem = async (
    itemId: string,
    decision: "approved" | "revision_requested" | "rejected"
  ) => {
    if (!workspaceId) return;
    const note = (reviewNotes[itemId] || "").trim();
    if ((decision === "revision_requested" || decision === "rejected") && note.length < 3) {
      onNotify("Please write a short note explaining your feedback.", "error");
      return;
    }
    setReviewBusyId(itemId);
    try {
      await api.contentStudio.producer.reviewItem(workspaceId, itemId, {
        decision,
        note: note || undefined,
        readyToPublish: decision === "approved",
      });
      setReviewOpenMode((prev) => ({ ...prev, [itemId]: null }));
      setReviewNotes((prev) => ({ ...prev, [itemId]: "" }));
      await loadAll();
      onRefreshOverview?.();
      onNotify(
        decision === "approved"
          ? "Content approved and marked Ready to Post."
          : decision === "revision_requested"
          ? "Revision request sent back to the production team."
          : "Concept archived with your feedback.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not submit review decision.", "error");
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleDownloadAsset = async (item: EnrichedContentItem, asset: ArtistContentAssetPublicDTO) => {
    if (!workspaceId) return;
    setDownloadingAssetId(asset.id);
    try {
      const blob = await api.contentStudio.producer.fetchPrivateAssetBlob(workspaceId, asset.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const ext = asset.mimeType === "image/jpeg" ? "jpg" : asset.mimeType === "image/webp" ? "webp" : "png";
      const safeName = item.title.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").slice(0, 40) || "keedohub-post";
      a.href = url;
      a.download = `${safeName}-v${asset.version}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify("Downloaded artwork. Use 'Mark as Posted' once you publish it.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Download failed.", "error");
    } finally {
      setDownloadingAssetId(null);
    }
  };

  const handleMarkPublished = async (item: EnrichedContentItem) => {
    if (!workspaceId) return;
    setMarkingPublishedId(item.id);
    try {
      await api.contentStudio.producer.markPublished(workspaceId, item.id, {
        platform: item.targetPlatforms[0] || "instagram",
      });
      await loadAll();
      onRefreshOverview?.();
      onNotify("Marked as posted in your studio archive.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not mark item as posted.", "error");
    } finally {
      setMarkingPublishedId(null);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
      onNotify("Copied caption to clipboard.", "success");
    } catch {
      onNotify("Could not copy caption.", "error");
    }
  };

  const pillarMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of pillars) map.set(p.id, p.label);
    return map;
  }, [pillars]);

  if (loading) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-6 space-y-3">
        <div className="h-4 w-52 rounded bg-white/[0.06] animate-pulse" />
        <div className="h-24 w-full rounded bg-white/[0.04] animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/[0.06] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-red-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Creative Lab Sub-View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E1E26] bg-[#0B0B0E] p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "deliverables" as const, label: "Prepared Drafts & Briefs" },
            { id: "motion_lyrics" as const, label: "Motion Storyboards & Lyrics Lab" },
            { id: "cover_visual" as const, label: "Cover & Visual Intelligence" },
          ].map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setLabSection(sub.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                labSection === sub.id
                  ? "bg-[#FF1E1E] text-white"
                  : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              {sub.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-mono text-zinc-500 px-2">
          10-Point Quality Gate Active
        </span>
      </div>

      {labSection === "motion_lyrics" && workspaceId && (
        <MotionLyricsBrainPanel workspaceId={workspaceId} onNotify={onNotify} />
      )}

      {labSection === "cover_visual" && workspaceId && (
        <CoverArtBrainPanel workspaceId={workspaceId} onNotify={onNotify} />
      )}

      {labSection === "deliverables" && (
      <>
      {/* 1. NATURAL-LANGUAGE REQUEST COMPOSER */}
      <form
        onSubmit={handleSubmitRequest}
        className="rounded-2xl border border-white/[0.08] bg-[#111115] p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF1E1E]" />
              <span>Request Custom Non-Release Content</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Tell KeedoHub what you want to share in plain words. We build a structured creative brief from your Artist DNA and produce artwork + captions for your approval.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3.5 py-2.5 text-xs text-zinc-300 flex flex-wrap items-center justify-between gap-2">
          <span>
            {creativeIdentityStatus === "approved"
              ? `Approved Creative Identity${creativeIdentityVersion ? ` v${creativeIdentityVersion}` : ""} active — your posts follow your verified palette, typography, and layout principles.`
              : "Creative Identity pending artist approval — KeedoHub styles new posts organically from your Artist DNA and approved photos until you approve an identity."}
          </span>
        </div>

        {/* Example quick-fills */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
            Quick Starting Ideas
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => setPromptText(qp)}
                className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer transition-colors text-left"
              >
                {qp}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-3">
            <div>
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                What Do You Want To Create?
              </label>
              <textarea
                rows={4}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="Example: Help me introduce my sound to new listeners this week without feeling overly promotional…"
                className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF1E1E]"
              />
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                Short Title (Optional)
              </label>
              <input
                type="text"
                value={titleText}
                onChange={(e) => setTitleText(e.target.value)}
                placeholder="Auto-titled from your prompt if left blank"
                className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF1E1E]"
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Primary Goal
                </label>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as ContentStudioGoal)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                >
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Content Pillar
                </label>
                <select
                  value={pillarId}
                  onChange={(e) => setPillarId((e.target.value || "") as ContentStudioPillarId | "")}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                >
                  <option value="">Auto-match from prompt</option>
                  {pillars.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                Visual Direction
              </label>
              <select
                value={visualFamily}
                onChange={(e) => setVisualFamily((e.target.value || "") as ContentStudioVisualFamily | "")}
                className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
              >
                <option value="">Let KeedoHub recommend & rotate styles</option>
                {visualFamilies.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.bestFor}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Platforms
                </div>
                <div className="flex flex-wrap gap-1">
                  {platforms.slice(0, 6).map((p) => {
                    const active = selectedPlatforms.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePlatform(p.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                          active
                            ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-white"
                            : "border-white/[0.08] bg-[#0B0B0E] text-zinc-400 hover:text-white"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Aspect Ratios
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ASPECT_OPTIONS.map((r) => {
                    const active = selectedRatios.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleRatio(r)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer transition-colors ${
                          active
                            ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-white"
                            : "border-white/[0.08] bg-[#0B0B0E] text-zinc-400 hover:text-white"
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Photo consent block */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={likenessConsentGranted}
                onChange={(e) => setLikenessConsentGranted(e.target.checked)}
                className="accent-[#FF1E1E]"
              />
              <span className="font-semibold">
                Allow my approved workspace photos & likeness on this artwork
              </span>
            </label>
            <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
              {approvedPhotos.length} approved non-release photo{approvedPhotos.length === 1 ? "" : "s"}
            </span>
          </div>
          {likenessConsentGranted && approvedPhotos.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {approvedPhotos.map((p) => {
                const picked = selectedPhotoIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePhoto(p.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] border cursor-pointer ${
                      picked
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                        : "border-white/[0.08] bg-[#111115] text-zinc-400 hover:text-white"
                    }`}
                  >
                    {p.title}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-zinc-500">
            Strictly separated from Release Campaign Kits · Artwork is only posted when you choose.
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? "Building Brief…" : "Submit Content Request"}</span>
          </button>
        </div>
      </form>

      {/* 2. PRODUCED DRAFTS & REVIEWABLES */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-white">
            Drafts &amp; Approved Content ({items.length})
          </h3>
          <span className="text-[11px] font-mono text-zinc-500">
            Private to your workspace · Download never auto-publishes
          </span>
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-[#111115] p-6 text-xs text-zinc-400">
            No finished drafts delivered yet. Submit a request above or send an idea from your Weekly Planner—your delivered visuals and captions will appear here for review.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {items.map((item) => {
              const mode = reviewOpenMode[item.id] || null;
              const openRevisions = (item.revisions || []).filter((r) => r.status === "open");
              const primaryCaption = [
                item.captionDraft || "",
                item.ctaText ? `\n${item.ctaText}` : "",
                item.hashtags && item.hashtags.length > 0 ? `\n${item.hashtags.join(" ")}` : "",
              ]
                .filter(Boolean)
                .join("");

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className={`font-bold uppercase ${statusToneClass(item.status)}`}>
                          {statusLabel(item.status)}
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-zinc-400">
                          {pillarMap.get(item.pillarId) || item.pillarId}
                        </span>
                        {item.motionArtifactKind && (
                          <>
                            <span className="text-zinc-600">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                              <Film className="w-3 h-3" />
                              {item.motionArtifactKind === "rendered_video"
                                ? "Rendered Video"
                                : "Storyboard Concept (Not Rendered Video)"}
                            </span>
                          </>
                        )}
                        {item.visualFamily && (
                          <>
                            <span className="text-zinc-600">·</span>
                            <span className="text-zinc-500">
                              {visualFamilies.find((v) => v.id === item.visualFamily)?.label || item.visualFamily}
                            </span>
                          </>
                        )}
                      </div>
                      <h4 className="text-base font-black text-white">{item.title}</h4>
                      <p className="text-xs text-zinc-400 leading-relaxed">{item.conceptSummary}</p>
                    </div>
                    <button
                      type="button"
                      disabled={loadingQualityId === item.id}
                      onClick={() => void handleInspectQualityGate(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0B0B0E] hover:border-zinc-500 px-3 py-1.5 text-[11px] font-bold text-zinc-200 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <ShieldCheck className={`w-3.5 h-3.5 ${(qualityReports[item.id] || item.presenceQualityGate)?.passed === false ? "text-amber-400" : "text-emerald-400"}`} />
                      <span>
                        {loadingQualityId === item.id
                          ? "Checking 10 Dimensions…"
                          : (qualityReports[item.id] || item.presenceQualityGate)
                          ? `10-Point Quality (${(qualityReports[item.id] || item.presenceQualityGate)?.overallScore}/100)`
                          : "Inspect 10-Point Quality Gate"}
                      </span>
                    </button>
                  </div>

                  {/* 10-Point Quality Gate Breakdown */}
                  {qualityExpanded[item.id] && (qualityReports[item.id] || item.presenceQualityGate) && (() => {
                    const qg = qualityReports[item.id] || item.presenceQualityGate!;
                    return (
                      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-white">{qg.summary}</span>
                          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                            Score {qg.overallScore}/100 · {qg.blockersCount} blocker(s) · {qg.warningsCount} warning(s)
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                          {qg.checks.map((chk) => (
                            <div
                              key={chk.dimension}
                              className="rounded-md border border-white/[0.06] bg-[#111115] px-2.5 py-1.5 flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-zinc-200">{chk.label}</div>
                                <div className="text-zinc-400 text-[10px] leading-snug">{chk.detail}</div>
                              </div>
                              <span
                                className={`font-mono text-[10px] font-bold uppercase shrink-0 ${
                                  chk.status === "pass"
                                    ? "text-emerald-400"
                                    : chk.status === "warn"
                                    ? "text-amber-300"
                                    : "text-red-400"
                                }`}
                              >
                                {chk.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Asset gallery */}
                  {item.assets && item.assets.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {item.assets.map((asset) => {
                        const previewUrl = assetUrls[asset.id];
                        return (
                          <div
                            key={asset.id}
                            className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] overflow-hidden flex flex-col"
                          >
                            <div className="aspect-square bg-[#08080A] flex items-center justify-center overflow-hidden">
                              {previewUrl ? (
                                <img
                                  src={previewUrl}
                                  alt={`${item.title} v${asset.version}`}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <div className="flex flex-col items-center gap-1.5 text-zinc-600 text-[11px]">
                                  <ImageIcon className="w-5 h-5" />
                                  <span>Loading preview…</span>
                                </div>
                              )}
                            </div>
                            <div className="p-3 flex items-center justify-between gap-2 border-t border-white/[0.06]">
                              <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                                v{asset.version} · {asset.aspectRatio}
                                {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
                              </div>
                              <button
                                type="button"
                                disabled={downloadingAssetId === asset.id}
                                onClick={() => void handleDownloadAsset(item, asset)}
                                className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.05] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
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

                  {/* Caption copy box */}
                  {primaryCaption && (
                    <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                          Ready-to-Post Caption
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(item.id, primaryCaption)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-300 hover:text-white cursor-pointer"
                        >
                          {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === item.id ? "Copied" : "Copy Caption"}</span>
                        </button>
                      </div>
                      <p className="text-xs text-zinc-200 whitespace-pre-line leading-relaxed">
                        {primaryCaption}
                      </p>
                    </div>
                  )}

                  {/* Open / addressed revision trail */}
                  {(item.revisions || []).length > 0 && (
                    <div className="rounded-xl border border-white/[0.06] bg-[#0B0B0E] p-3 space-y-1.5">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                        Revision History ({item.revisions.length})
                      </div>
                      {item.revisions.map((rev) => (
                        <div key={rev.id} className="text-xs flex items-baseline justify-between gap-2">
                          <span className="text-zinc-300">{rev.message}</span>
                          <span className="text-[10px] font-mono uppercase text-zinc-500 shrink-0">
                            {rev.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Review actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                    <div className="text-[11px] font-mono text-zinc-500">
                      {openRevisions.length > 0
                        ? `${openRevisions.length} revision note open with production`
                        : item.status === "published" && item.publishedAt
                        ? `Manually marked posted on ${item.publishedAt.slice(0, 10)}`
                        : `Platforms: ${item.targetPlatforms.join(", ")}`}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(item.status === "awaiting_artist_review" || item.status === "revision_requested") && (
                        <>
                          <button
                            type="button"
                            disabled={reviewBusyId === item.id}
                            onClick={() => void handleReviewItem(item.id, "approved")}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve &amp; Ready</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReviewOpenMode((prev) => ({
                                ...prev,
                                [item.id]: mode === "revision" ? null : "revision",
                              }))
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span>Request Changes</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReviewOpenMode((prev) => ({
                                ...prev,
                                [item.id]: mode === "reject" ? null : "reject",
                              }))
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-transparent px-3 py-1.5 text-xs font-bold text-zinc-400 hover:text-red-300 cursor-pointer whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject Concept</span>
                          </button>
                        </>
                      )}

                      {(item.status === "approved" || item.status === "ready_to_publish") && (
                        <>
                          {onOpenPublishingDesk && (
                            <button
                              type="button"
                              onClick={() => onOpenPublishingDesk(item.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Open in Publishing Desk</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={markingPublishedId === item.id}
                            onClick={() => void handleMarkPublished(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{markingPublishedId === item.id ? "Saving…" : "Mark as Posted"}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {mode && (
                    <div className="rounded-xl border border-white/[0.1] bg-[#0B0B0E] p-3.5 space-y-2.5">
                      <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">
                        {mode === "revision"
                          ? "Explain What Should Change"
                          : "Explain Why This Concept Is Not Suitable"}
                      </label>
                      <textarea
                        rows={2}
                        value={reviewNotes[item.id] || ""}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder={
                          mode === "revision"
                            ? "Example: Shorten the headline and make the caption sound more conversational."
                            : "Example: Too dark for my current visual chapter."
                        }
                        className="w-full rounded-lg border border-white/[0.1] bg-[#111115] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewOpenMode((prev) => ({ ...prev, [item.id]: null }))}
                          className="rounded-lg px-3 py-1.5 text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={reviewBusyId === item.id}
                          onClick={() =>
                            void handleReviewItem(
                              item.id,
                              mode === "revision" ? "revision_requested" : "rejected"
                            )
                          }
                          className="rounded-lg bg-[#FF1E1E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                        >
                          {reviewBusyId === item.id
                            ? "Submitting…"
                            : mode === "revision"
                            ? "Send Revision Request"
                            : "Confirm Rejection"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. SUBMITTED REQUESTS & STRUCTURED CREATIVE BRIEFS */}
      <section className="space-y-3">
        <h3 className="text-sm font-black uppercase tracking-wider text-white">
          Submitted Requests &amp; Creative Briefs ({requests.length})
        </h3>
        {requests.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-[#111115] p-5 text-xs text-zinc-400">
            No content requests yet. Use the form above or click "Send to Studio" on any Weekly Planner slot.
          </div>
        ) : (
          <div className="space-y-2.5">
            {requests.map((req) => {
              const isOpen = Boolean(expandedRequestIds[req.id]);
              const brief = req.structuredBrief;
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-white/[0.08] bg-[#111115] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedRequestIds((prev) => ({ ...prev, [req.id]: !isOpen }))
                    }
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className={`font-bold uppercase ${statusToneClass(req.status)}`}>
                          {statusLabel(req.status)}
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-zinc-400">
                          {brief?.pillarLabel || pillarMap.get(req.pillarId || "") || "Content Brief"}
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-zinc-500 tabular-nums">{req.createdAt.slice(0, 10)}</span>
                      </div>
                      <div className="text-sm font-bold text-white truncate mt-0.5">{req.title}</div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                  </button>

                  {isOpen && brief && (
                    <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] space-y-3 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-lg bg-[#0B0B0E] p-3 space-y-1">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                            Creative Concept
                          </div>
                          <p className="text-zinc-200 leading-relaxed">{brief.creativeConcept}</p>
                        </div>
                        <div className="rounded-lg bg-[#0B0B0E] p-3 space-y-1">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                            Visual Direction &amp; Format
                          </div>
                          <p className="text-zinc-200">{brief.visualDirection}</p>
                          <div className="text-[11px] font-mono text-zinc-400 pt-1">
                            Format: {brief.recommendedFormat.replace(/_/g, " ")} · Ratio {brief.targetAspectRatio} ·{" "}
                            {brief.recommendedProductionApproachLabel}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#0B0B0E] p-3 space-y-1">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                          Proposed Headline &amp; Caption Draft
                        </div>
                        <div className="font-bold text-white">{brief.proposedHeadline}</div>
                        <p className="text-zinc-300 leading-relaxed">{brief.captionDraft}</p>
                      </div>

                      {brief.missingMaterialsPrompt && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3 space-y-2">
                          <div className="text-[11px] font-bold text-amber-200">
                            Information Needed: {brief.missingMaterialsPrompt}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={clarifyInputs[req.id] || ""}
                              onChange={(e) =>
                                setClarifyInputs((prev) => ({ ...prev, [req.id]: e.target.value }))
                              }
                              placeholder="Add missing song title, venue, or note…"
                              className="flex-1 min-w-[200px] rounded-lg border border-white/[0.12] bg-[#0B0B0E] px-3 py-1.5 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={updatingBriefId === req.id}
                              onClick={() => void handleUpdateBriefWithContext(req.id)}
                              className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold text-black cursor-pointer disabled:opacity-60 whitespace-nowrap"
                            >
                              {updatingBriefId === req.id ? "Updating…" : "Update Brief"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      </>
      )}
    </div>
  );
}

export default ArtistContentProducerPanel;
