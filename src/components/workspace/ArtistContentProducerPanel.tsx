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
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { fetchCachedAuthorizedImageUrl } from "../../utils/smartImage";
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
  ContentStudioSubmissionType,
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

const DEFAULT_SUBMISSION_TYPES: Array<{
  id: ContentStudioSubmissionType;
  label: string;
  description: string;
  examples: string[];
}> = [
  {
    id: "promotional_design",
    label: "Promotional Design",
    description: "Event flyers, announcements, or streaming reminders.",
    examples: ["Live gig announcement flyer", "Booking open graphic", "Streaming spotlight card"],
  },
  {
    id: "artist_story_quote",
    label: "Artist Story or Quote",
    description: "Personal reflections, origin stories, or lyric quotes.",
    examples: ["Why I make music quote", "Origin story carousel", "Late-night studio reflection"],
  },
  {
    id: "music_song_visual",
    label: "Music or Song Visual",
    description: "Visuals celebrating an existing song or lyric moment.",
    examples: ["Lyric spotlight graphic", "Song moodboard card", "Throwback catalog feature"],
  },
  {
    id: "social_media_content",
    label: "Social Media Content",
    description: "Everyday posts, fan questions, or status updates.",
    examples: ["Fan conversation prompt", "Weekend check-in status", "This week in my world"],
  },
  {
    id: "motion_concept",
    label: "Animated or Motion Concept",
    description: "Short vertical video concepts or storyboard directions.",
    examples: ["Reel storyboard concept", "Animated quote direction", "Visualizer mood sequence"],
  },
  {
    id: "special_occasion",
    label: "Special Occasion",
    description: "Milestones, birthdays, holidays, or fan thank-you notes.",
    examples: ["Career milestone post", "Holiday greeting visual", "Fan thank-you graphic"],
  },
  {
    id: "something_else",
    label: "Something Else",
    description: "Any unique creative idea for our team to shape.",
    examples: ["Collaborator shoutout", "Listening party invite", "Creative mood graphic"],
  },
];

const ASPECT_OPTIONS: ArtistContentStudioAspectRatio[] = ["4:5", "1:1", "9:16"];

function statusLabel(status: string): string {
  switch (status) {
    case "submitted":
      return "Received";
    case "in_review":
      return "Under Review";
    case "awaiting_information":
      return "Awaiting Information";
    case "in_production":
      return "In Production";
    case "quality_review":
      return "Quality Review";
    case "awaiting_artist_approval":
    case "awaiting_artist_review":
      return "Awaiting Artist Approval";
    case "revision_requested":
      return "Revision Requested";
    case "approved":
      return "Approved";
    case "ready_to_publish":
      return "Ready to Publish";
    case "published":
      return "Published";
    case "completed":
      return "Delivered";
    case "cancelled":
      return "Cancelled";
    case "archived":
      return "Archived";
    default:
      return status.replace(/_/g, " ");
  }
}

function statusToneClass(status: string): string {
  if (status === "awaiting_artist_review" || status === "awaiting_artist_approval" || status === "awaiting_information") {
    return "text-amber-300";
  }
  if (status === "approved" || status === "ready_to_publish" || status === "published" || status === "completed") {
    return "text-emerald-400";
  }
  if (status === "revision_requested" || status === "in_production" || status === "quality_review") {
    return "text-sky-300";
  }
  if (status === "archived" || status === "cancelled") return "text-zinc-500";
  return "text-zinc-300";
}

export function ArtistContentProducerPanel({
  onNotify,
  onPendingCountChange,
  onOpenPublishingDesk,
  onRefreshOverview,
  openSubmissionSignal,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onPendingCountChange?: (count: number) => void;
  onOpenPublishingDesk?: (itemId?: string) => void;
  onRefreshOverview?: () => void;
  openSubmissionSignal?: number;
}) {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.id;
  const formRef = useRef<HTMLFormElement | null>(null);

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

  // Composer state (simple managed-service creative submission)
  const [submissionTypes, setSubmissionTypes] = useState(DEFAULT_SUBMISSION_TYPES);
  const [selectedType, setSelectedType] = useState<ContentStudioSubmissionType>("promotional_design");
  const [promptText, setPromptText] = useState("");
  const [titleText, setTitleText] = useState("");
  const [optionalMusicReference, setOptionalMusicReference] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [goal, setGoal] = useState<ContentStudioGoal>("stay_visible");
  const [pillarId, setPillarId] = useState<ContentStudioPillarId | "">("");
  const [visualFamily, setVisualFamily] = useState<ContentStudioVisualFamily | "">("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<ContentStudioPlatform[]>(["instagram"]);
  const [selectedRatios, setSelectedRatios] = useState<ArtistContentStudioAspectRatio[]>(["4:5"]);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [likenessConsentGranted, setLikenessConsentGranted] = useState(false);
  const [uploadedRefs, setUploadedRefs] = useState<
    Array<{ id: string; fileName: string; kind: "photo" | "artwork" | "inspiration" | "other"; dataUri: string }>
  >([]);
  const [lastConfirmation, setLastConfirmation] = useState<{
    message: string;
    referenceCode?: string;
    statusLabel: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    if (openSubmissionSignal && openSubmissionSignal > 0) {
      setLabSection("deliverables");
      setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  }, [openSubmissionSignal]);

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
  const [approvedCharacters, setApprovedCharacters] = useState<
    import("../../types").CharacterProfilePublicDTO[]
  >([]);

  useEffect(() => {
    return () => {
      assetUrlsRef.current = {};
    };
  }, []);

  const loadAll = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const [foundationRes, reqRes, itemsRes, charRes] = await Promise.all([
        api.contentStudio.planner.getFoundation(workspaceId),
        api.contentStudio.producer.listRequests(workspaceId),
        api.contentStudio.producer.listItems(workspaceId),
        api.characterIntelligence.workspaceListApprovedCharacters(workspaceId).catch(() => ({ characters: [] })),
      ]);
      setApprovedCharacters(charRes.characters || []);
      setPillars(foundationRes.pillars || []);
      setVisualFamilies(foundationRes.visualFamilies || []);
      setPlatforms(foundationRes.platforms || []);
      setGoals(foundationRes.goals || []);
      if (Array.isArray(foundationRes.submissionTypes) && foundationRes.submissionTypes.length > 0) {
        setSubmissionTypes(foundationRes.submissionTypes);
      }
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
    assetUrlsRef.current = {};
    assetRequestedRef.current.clear();
    setAssetUrls({});
    void loadAll();
  }, [workspaceId, loadAll]);

  // Authenticated private image preview fetch via shared LRU thumbnail cache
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
          const cacheKey = `cs2:${workspaceId}:${a.id}:thumb`;
          const url = await fetchCachedAuthorizedImageUrl(cacheKey, () =>
            api.contentStudio.producer.fetchPrivateAssetBlob(workspaceId, a.id, false, "thumb")
          );
          if (cancelled) return;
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

  const handleRefFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "photo" | "artwork" | "inspiration"
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    const remaining = Math.max(0, 4 - uploadedRefs.length);
    if (remaining === 0) {
      onNotify("You can attach up to 4 images per request.", "info");
      return;
    }
    const allowed = new Set(["image/png", "image/jpeg", "image/webp"]);
    for (const file of files.slice(0, remaining)) {
      if (!allowed.has(file.type)) {
        onNotify(`${file.name}: please upload PNG, JPEG, or WebP images.`, "error");
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        onNotify(`${file.name}: image must be 10 MB or smaller.`, "error");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUri = typeof reader.result === "string" ? reader.result : "";
        if (!dataUri) return;
        setUploadedRefs((prev) => [
          ...prev.slice(0, 3),
          {
            id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            kind,
            dataUri,
          },
        ]);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    const cleanPrompt = promptText.trim();
    if (cleanPrompt.length < 4) {
      onNotify("Tell us a little about what you'd like us to create.", "error");
      return;
    }

    setSubmitting(true);
    setLastConfirmation(null);
    try {
      const res = await api.contentStudio.producer.createRequest(workspaceId, {
        title: titleText.trim() || undefined,
        artistPrompt: cleanPrompt,
        submissionType: selectedType,
        optionalMusicReference: optionalMusicReference.trim() || undefined,
        deadlineDate: deadlineDate || undefined,
        additionalInstructions: additionalInstructions.trim() || undefined,
        referenceAttachments: uploadedRefs.map(({ fileName, kind, dataUri }) => ({
          fileName,
          kind,
          dataUri,
        })),
        goal,
        pillarId: pillarId || undefined,
        visualFamilyPreference: visualFamily || undefined,
        targetPlatforms: selectedPlatforms,
        preferredAspectRatios: selectedRatios,
        approvedPhotoAssetIds: likenessConsentGranted ? selectedPhotoIds : [],
        likenessConsentGranted: likenessConsentGranted || uploadedRefs.some((r) => r.kind === "photo"),
        clientRequestId: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      });
      setRequests((prev) => [res.request, ...prev.filter((r) => r.id !== res.request.id)]);
      setExpandedRequestIds((prev) => ({ ...prev, [res.request.id]: true }));
      const confirmMsg =
        res.confirmationMessage ||
        "Your creative request has been received. Our Creative Department will review it and prepare the next steps.";
      setLastConfirmation({
        message: confirmMsg,
        referenceCode: res.request.referenceCode,
        statusLabel: res.request.artistStatusLabel || "Received",
        title: res.request.title,
      });
      setPromptText("");
      setTitleText("");
      setOptionalMusicReference("");
      setDeadlineDate("");
      setAdditionalInstructions("");
      setUploadedRefs([]);
      onRefreshOverview?.();
      onNotify(confirmMsg, "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not submit your creative request.", "error");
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
        <span className="text-[11px] text-zinc-500 px-2">
          Reviewed by our Creative Department before you approve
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
      {/* 1. SIMPLE GUIDED ARTIST SUBMISSION FORM */}
      <form
        ref={formRef}
        onSubmit={handleSubmitRequest}
        className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF1E1E]" />
              <span>What would you like us to create?</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Choose what you need and share a short note or reference photo. Our Creative Department handles the design and sends it back for your approval.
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

        {/* Submission Confirmation Banner */}
        {lastConfirmation && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-300">
                <Check className="w-4 h-4" />
                <span>{lastConfirmation.statusLabel}</span>
                {lastConfirmation.referenceCode && (
                  <span className="font-mono text-[11px] text-emerald-200/90">
                    · Ref {lastConfirmation.referenceCode}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-100 leading-relaxed">{lastConfirmation.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setLastConfirmation(null)}
              className="text-[11px] font-bold text-emerald-200 hover:text-white cursor-pointer shrink-0 self-start sm:self-center"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Approved Character Masters (only shown when present in workspace) */}
        {approvedCharacters.length > 0 && (
          <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3.5 space-y-2">
            <div className="text-[11px] font-bold text-zinc-200">
              Approved Character References ({approvedCharacters.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {approvedCharacters.map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 flex items-center gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{ch.characterName}</div>
                    <div className="text-[10px] text-zinc-400">
                      {ch.visualStyle} · {ch.representationType.replace(/_/g, " ")}
                      {ch.approvedMasterVersion ? ` · Master v${ch.approvedMasterVersion.versionNumber}` : ""}
                    </div>
                  </div>
                  {ch.likenessConsentRequired && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextGranted = !(ch.likenessConsentGranted && !ch.likenessRevokedAt);
                        void api.characterIntelligence
                          .workspaceSetLikenessConsent(workspaceId, ch.id, { granted: nextGranted })
                          .then(() => loadAll());
                      }}
                      className="text-[10px] px-2 py-1 rounded border border-white/15 text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                    >
                      {ch.likenessConsentGranted && !ch.likenessRevokedAt ? "Revoke consent" : "Grant consent"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 1: 7 Clear Request Types */}
        <div className="space-y-2">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
            1. Pick a creative type
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {submissionTypes.map((st) => {
              const active = selectedType === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedType(st.id)}
                  className={`text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1 ${
                    active
                      ? "border-[#FF1E1E] bg-[#FF1E1E]/10"
                      : "border-white/[0.08] bg-[#0B0B0E] hover:border-white/25"
                  }`}
                >
                  <div className={`text-xs font-bold ${active ? "text-white" : "text-zinc-200"}`}>
                    {st.label}
                  </div>
                  <div className="text-[11px] text-zinc-400 leading-snug">{st.description}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Helpful examples for selected type */}
        {(() => {
          const currentMeta = submissionTypes.find((s) => s.id === selectedType);
          if (!currentMeta?.examples?.length) return null;
          return (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-zinc-500 mr-1">Examples:</span>
              {currentMeta.examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    if (!promptText.trim()) setPromptText(ex);
                    if (!titleText.trim()) setTitleText(ex);
                  }}
                  className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:text-white hover:border-white/25 cursor-pointer"
                >
                  {ex}
                </button>
              ))}
            </div>
          );
        })()}

        {/* Step 2: Description & Optional Supporting Info */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-3">
            <div>
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                2. Tell us about your idea
              </label>
              <textarea
                rows={4}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="Share what you want to announce, celebrate, or say. You can keep it short — our team will shape the creative direction."
                className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF1E1E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Title (Optional)
                </label>
                <input
                  type="text"
                  value={titleText}
                  onChange={(e) => setTitleText(e.target.value)}
                  placeholder="Short name for this piece"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>
              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Song or Music Reference (Optional)
                </label>
                <input
                  type="text"
                  value={optionalMusicReference}
                  onChange={(e) => setOptionalMusicReference(e.target.value)}
                  placeholder="e.g. Song name or lyric line"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            {/* Reference Image Upload */}
            <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-300">
                  3. Upload photos or references (Optional)
                </span>
                <span className="text-[10px] font-mono text-zinc-500">{uploadedRefs.length}/4</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1.5 text-[11px] font-bold text-zinc-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Add Photo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => handleRefFileSelect(e, "photo")}
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-transparent hover:bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-zinc-300 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Inspiration</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleRefFileSelect(e, "inspiration")}
                  />
                </label>
              </div>
              {uploadedRefs.length > 0 && (
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {uploadedRefs.map((att) => (
                    <div key={att.id} className="relative rounded-md overflow-hidden border border-white/[0.1] aspect-square bg-[#14141A]">
                      <img src={att.dataUri} alt={att.fileName} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setUploadedRefs((prev) => prev.filter((r) => r.id !== att.id))}
                        className="absolute top-0.5 right-0.5 rounded-full bg-black/80 p-0.5 text-white hover:bg-[#FF1E1E] cursor-pointer"
                        aria-label="Remove image"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-zinc-500">PNG, JPEG, or WebP up to 10 MB each.</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Deadline / Event Date
                </label>
                <input
                  type="date"
                  value={deadlineDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E] tabular-nums"
                />
              </div>
              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Format
                </label>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {ASPECT_OPTIONS.map((r) => {
                    const active = selectedRatios.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleRatio(r)}
                        className={`rounded-md px-2 py-1.5 text-[11px] font-mono font-bold border cursor-pointer transition-colors ${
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

            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 mb-1">
                Where will you post this?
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
          </div>
        </div>

        {/* Collapsible Extra Details */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowMoreOptions((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
          >
            <span>More options (notes, visual feel &amp; approved photos)</span>
            {showMoreOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showMoreOptions && (
            <div className="px-3.5 pb-3.5 pt-1 border-t border-white/[0.06] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                    Additional Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={additionalInstructions}
                    onChange={(e) => setAdditionalInstructions(e.target.value)}
                    placeholder="Tone, date/time text, colors to avoid…"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#111115] px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                    Preferred Style (Optional)
                  </label>
                  <select
                    value={visualFamily}
                    onChange={(e) => setVisualFamily((e.target.value || "") as ContentStudioVisualFamily | "")}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#111115] px-2.5 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="">
                      {creativeIdentityStatus === "approved"
                        ? `Use my approved Creative Identity${creativeIdentityVersion ? ` v${creativeIdentityVersion}` : ""}`
                        : "Let the Creative Department choose"}
                    </option>
                    {visualFamilies.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={likenessConsentGranted}
                    onChange={(e) => setLikenessConsentGranted(e.target.checked)}
                    className="accent-[#FF1E1E]"
                  />
                  <span className="font-semibold">
                    Allow my approved workspace photos on this design
                  </span>
                </label>
                <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                  {approvedPhotos.length} approved photo{approvedPhotos.length === 1 ? "" : "s"}
                </span>
              </div>
              {likenessConsentGranted && approvedPhotos.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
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
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-zinc-500">
            Partial ideas are welcome. You approve every design before anything is ready to publish.
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? "Sending…" : "Tell us what you'd like us to create"}</span>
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
                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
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
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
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
                                  loading="lazy"
                                  decoding="async"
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
            No requests yet. Share an idea above or select "Have team create this" on any post in My Plan.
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
                          {req.artistStatusLabel || statusLabel(req.status)}
                        </span>
                        {req.referenceCode && (
                          <>
                            <span className="text-zinc-600">·</span>
                            <span className="text-zinc-400">{req.referenceCode}</span>
                          </>
                        )}
                        <span className="text-zinc-600">·</span>
                        <span className="text-zinc-400">
                          {req.submissionTypeLabel || brief?.pillarLabel || pillarMap.get(req.pillarId || "") || "Creative Request"}
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-zinc-500 tabular-nums">{req.createdAt.slice(0, 10)}</span>
                      </div>
                      <div className="text-sm font-bold text-white truncate mt-0.5">{req.title}</div>
                      {req.status === "awaiting_information" && req.awaitingInfoPrompt && (
                        <div className="text-[11px] text-amber-300 mt-1">
                          Team needs info: {req.awaitingInfoPrompt}
                        </div>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                  </button>

                  {isOpen && brief && (
                    <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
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
