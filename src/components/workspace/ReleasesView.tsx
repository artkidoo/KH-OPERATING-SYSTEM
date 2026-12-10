import React, { useState, useEffect, useCallback } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  Music,
  Plus,
  Calendar,
  Layers,
  Sparkles,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Download,
  Disc3,
  Search,
  Lock,
  Unlock,
  PauseCircle,
  XCircle,
  RefreshCw,
  ShieldCheck,
  MessageSquare,
  Upload,
  Trash2,
  Play,
  FileAudio,
} from "lucide-react";
import { ArtistReleasePlan, ReleaseAiRecommendations, ReleaseDeliverableStatus } from "../../types";
import { RequestCoverArtworkModal } from "./RequestCoverArtworkModal";
import {
  DeliverablesGridSkeleton,
  ReleasesListGridSkeleton,
  ReleaseStrategySkeleton,
  useDelayedLoading,
} from "../skeletons/ModuleSkeletons";

function ProgressiveArtworkImage({
  src,
  alt,
  className = "w-full h-full object-cover",
  fallback,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[var(--bento-elevated)] text-[var(--bento-subtle)]">
        {fallback || <Disc3 className="w-6 h-6" />}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[var(--bento-elevated)]">
      {!loaded && (
        <div className="absolute inset-0 skeleton-shimmer motion-reduce:animate-none" />
      )}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${className} transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
        referrerPolicy="no-referrer"
      />
    </div>
  );
}

export function ReleasesView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateTab?: (tab: any) => void;
  onNavigateSection?: (section: string) => void;
}) {
  const {
    releases,
    isLoading: isLoadingWorkspace,
    createRelease,
    updateRelease,
    rescheduleRelease,
    submitStudioRequest,
    refreshWorkspace,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();

  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(
    releases[0]?.id || null
  );
  const [releasePlan, setReleasePlan] = useState<ArtistReleasePlan | null>(null);
  const [aiRecommendations, setAiRecommendations] = useState<ReleaseAiRecommendations | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);
  const [visibleDeliverablesCount, setVisibleDeliverablesCount] = useState(4);
  const loadMoreSentinelRef = React.useRef<HTMLDivElement | null>(null);
  const activeFetchSeqRef = React.useRef(0);

  const [isNewReleaseModalOpen, setIsNewReleaseModalOpen] = useState(false);
  const [isCoverArtworkModalOpen, setIsCoverArtworkModalOpen] = useState(false);

  useEffect(() => {
    if (!isNewReleaseModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsNewReleaseModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isNewReleaseModalOpen]);
  const [searchQuery, setSearchQuery] = useState("");
  const [requestingKey, setRequestingKey] = useState<string | null>(null);

  // Release Lifecycle Action States (inline — no window.prompt/confirm)
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [showPostponeForm, setShowPostponeForm] = useState(false);
  const [postponeReason, setPostponeReason] = useState("");
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [isUpdatingLifecycle, setIsUpdatingLifecycle] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editReleaseType, setEditReleaseType] = useState("Single");
  const [editSongStory, setEditSongStory] = useState("");
  const [editCreativeNotes, setEditCreativeNotes] = useState("");

  // Inline Cover Review Actions
  const [showRevisionInput, setShowRevisionInput] = useState(false);
  const [revisionReason, setRevisionReason] = useState("");
  const [isReviewActionBusy, setIsReviewActionBusy] = useState(false);

  // New Release Form State
  const [newTitle, setNewTitle] = useState("");
  const [newArtist, setNewArtist] = useState(activeWorkspace?.name || "");
  const [newReleaseType, setNewReleaseType] = useState("Single");
  const [newReleaseDate, setNewReleaseDate] = useState("");
  const [newGenre, setNewGenre] = useState("");
  const [newFeaturedArtists, setNewFeaturedArtists] = useState("");
  const [newProducer, setNewProducer] = useState("");
  const [newSongwriter, setNewSongwriter] = useState("");
  const [newLyrics, setNewLyrics] = useState("");
  const [newSongStory, setNewSongStory] = useState("");
  const [newStreamingLink, setNewStreamingLink] = useState("");
  const [newPreSaveLink, setNewPreSaveLink] = useState("");
  const [newReferenceImages, setNewReferenceImages] = useState("");
  const [newCreativeNotes, setNewCreativeNotes] = useState("");
  const [newAudioFile, setNewAudioFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Private Master Audio state
  const [audioUploading, setAudioUploading] = useState(false);
  const [audioUploadProgress, setAudioUploadProgress] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioStreamUrl, setAudioStreamUrl] = useState<string | null>(null);
  const [audioStreamLoading, setAudioStreamLoading] = useState(false);
  const [confirmAudioDelete, setConfirmAudioDelete] = useState(false);
  const [audioBusyRemove, setAudioBusyRemove] = useState(false);
  const audioFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const selectedRelease = releases.find((r) => r.id === selectedReleaseId) || releases[0] || null;

  useEffect(() => {
    if (!selectedReleaseId && releases.length > 0) {
      setSelectedReleaseId(releases[0].id);
    }
  }, [releases, selectedReleaseId]);

  const loadReleasePlanAndStrategy = useCallback(async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id) {
      setReleasePlan(null);
      setAiRecommendations(null);
      setIsLoadingPlan(false);
      setIsLoadingRecommendations(false);
      return;
    }
    const fetchSeq = ++activeFetchSeqRef.current;
    const isSwitchingRelease = releasePlan?.releaseId !== selectedRelease.id;
    if (isSwitchingRelease) {
      setAiRecommendations(null);
      setVisibleDeliverablesCount(4);
    }

    setIsLoadingPlan(true);
    setIsLoadingRecommendations(true);

    // Stage 1: Fetch core release plan independently so Cover Milestone + Rollout Deliverables render first
    api.releases
      .getPlan(activeWorkspace.id, selectedRelease.id)
      .then((planRes) => {
        if (activeFetchSeqRef.current !== fetchSeq) return;
        setReleasePlan(planRes.plan);
      })
      .catch(() => {
        if (activeFetchSeqRef.current !== fetchSeq) return;
        setReleasePlan(null);
      })
      .finally(() => {
        if (activeFetchSeqRef.current === fetchSeq) {
          setIsLoadingPlan(false);
        }
      });

    // Stage 2: Fetch grounded AI strategy asynchronously without blocking deliverables grid
    api.releases
      .getAiRecommendations(activeWorkspace.id, selectedRelease.id)
      .then((recRes) => {
        if (activeFetchSeqRef.current !== fetchSeq) return;
        if (recRes?.recommendations) {
          setAiRecommendations(recRes.recommendations);
        }
      })
      .catch(() => {
        if (activeFetchSeqRef.current !== fetchSeq) return;
      })
      .finally(() => {
        if (activeFetchSeqRef.current === fetchSeq) {
          setIsLoadingRecommendations(false);
        }
      });
  }, [activeWorkspace?.id, selectedRelease?.id, selectedRelease?.updatedAt]);

  useEffect(() => {
    loadReleasePlanAndStrategy();
    setShowRescheduleForm(false);
    setShowPostponeForm(false);
    setConfirmCancelOpen(false);
    setShowEditForm(false);
    setShowRevisionInput(false);
    setAudioError(null);
    setAudioStreamUrl(null);
    setConfirmAudioDelete(false);
    setAudioUploadProgress(0);
  }, [loadReleasePlanAndStrategy]);

  // Stage 3: Progressive batched reveal of Rollout Deliverables cards (4 initial + incremental batches)
  const totalDeliverables = releasePlan?.deliverables?.length || 0;
  useEffect(() => {
    if (!releasePlan?.releaseId || totalDeliverables <= visibleDeliverablesCount) return;

    const advanceBatch = () => {
      setVisibleDeliverablesCount((prev) => Math.min(totalDeliverables, prev + 4));
    };

    const el = loadMoreSentinelRef.current;
    let observer: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            advanceBatch();
          }
        },
        { rootMargin: "120px" }
      );
      observer.observe(el);
    }

    const timer = window.setTimeout(advanceBatch, 180);
    return () => {
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, [releasePlan?.releaseId, totalDeliverables, visibleDeliverablesCount]);

  const handleCreateRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      onNotify("Please enter a release title", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const targetDate =
        newReleaseDate || new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];

      const created = await createRelease({
        title: newTitle.trim(),
        artistName: newArtist.trim() || activeWorkspace?.name || "Artist",
        releaseType: newReleaseType,
        releaseDate: targetDate,
        genre: newGenre.trim() || "Alternative",
        status: "planning",
        coverStatus: "not_requested",
        featuredArtists: newFeaturedArtists
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        producer: newProducer.trim(),
        songwriter: newSongwriter.trim(),
        songStory: newSongStory.trim(),
        streamingLink: newStreamingLink.trim(),
        preSaveLink: newPreSaveLink.trim(),
        referenceImages: newReferenceImages
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        creativeNotes: newCreativeNotes.trim(),
        lyrics: {
          fullText: newLyrics.trim(),
        },
        assetKitStatus: {},
      } as any);

      if (created?.id && newAudioFile && activeWorkspace?.id) {
        try {
          await api.releases.uploadMasterAudio(activeWorkspace.id, created.id, newAudioFile);
          await refreshWorkspace();
          onNotify(`Release "${newTitle}" and master audio "${newAudioFile.name}" uploaded.`, "success");
        } catch (audioErr: any) {
          onNotify(
            `Release "${newTitle}" created, but master audio upload failed: ${audioErr?.message || "Invalid audio file"}`,
            "error"
          );
        }
      } else {
        onNotify(
          `Release "${newTitle}" created. Request Cover Artwork as Milestone 1 to unlock rollout assets.`,
          "success"
        );
      }
      setIsNewReleaseModalOpen(false);
      setNewTitle("");
      setNewFeaturedArtists("");
      setNewProducer("");
      setNewSongwriter("");
      setNewLyrics("");
      setNewSongStory("");
      setNewCreativeNotes("");
      setNewAudioFile(null);

      if (created?.id) {
        setSelectedReleaseId(created.id);
      }
    } catch (err: any) {
      onNotify(err.message || "Failed to create release", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const ALLOWED_AUDIO_EXTS = [".mp3", ".wav", ".flac", ".m4a", ".aac"];

  const validateClientAudioFile = (file: File): string | null => {
    const lower = file.name.toLowerCase();
    if (!ALLOWED_AUDIO_EXTS.some((ext) => lower.endsWith(ext))) {
      return "Unsupported format. Please upload .mp3, .wav, .flac, .m4a, or .aac audio.";
    }
    if (file.size === 0) {
      return "Selected audio file is empty.";
    }
    if (file.size > 50 * 1024 * 1024) {
      return "Audio file exceeds the 50 MB single-file upload limit.";
    }
    return null;
  };

  const handleMasterAudioUpload = async (file: File) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    const clientErr = validateClientAudioFile(file);
    if (clientErr) {
      setAudioError(clientErr);
      onNotify(clientErr, "error");
      return;
    }
    setAudioError(null);
    setAudioUploading(true);
    setAudioUploadProgress(5);
    setAudioStreamUrl(null);
    try {
      await api.releases.uploadMasterAudio(activeWorkspace.id, selectedRelease.id, file, (pct) => {
        setAudioUploadProgress(pct);
      });
      await refreshWorkspace();
      await loadReleasePlanAndStrategy();
      onNotify(`Master audio "${file.name}" securely attached to ${selectedRelease.title}.`, "success");
    } catch (err: any) {
      const msg = err?.message || "Failed to upload master audio";
      setAudioError(msg);
      onNotify(msg, "error");
    } finally {
      setAudioUploading(false);
      if (audioFileInputRef.current) {
        audioFileInputRef.current.value = "";
      }
    }
  };

  const handleLoadAudioPlayback = async () => {
    const assetId = selectedRelease?.masterAudioAssetId || selectedRelease?.audioAssetId;
    if (!activeWorkspace?.id || !assetId) return;
    setAudioStreamLoading(true);
    setAudioError(null);
    try {
      const res = await api.releases.getMasterAudioStreamUrl(activeWorkspace.id, assetId);
      setAudioStreamUrl(res.streamUrl);
    } catch (err: any) {
      const msg = err?.message || "Failed to authorize private audio stream";
      setAudioError(msg);
      onNotify(msg, "error");
    } finally {
      setAudioStreamLoading(false);
    }
  };

  const handleRemoveMasterAudio = async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setAudioBusyRemove(true);
    setAudioError(null);
    try {
      const res = await api.releases.removeMasterAudio(activeWorkspace.id, selectedRelease.id);
      setAudioStreamUrl(null);
      setConfirmAudioDelete(false);
      await refreshWorkspace();
      await loadReleasePlanAndStrategy();
      onNotify(
        res.archived
          ? "Master audio unlinked from release and archived for existing production briefs."
          : "Master audio removed from release.",
        "info"
      );
    } catch (err: any) {
      const msg = err?.message || "Failed to remove master audio";
      setAudioError(msg);
      onNotify(msg, "error");
    } finally {
      setAudioBusyRemove(false);
    }
  };

  const formatAudioBytes = (bytes?: number) => {
    if (!bytes || bytes <= 0) return "—";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleRequestDeliverable = async (item: ArtistReleasePlan["deliverables"][number]) => {
    if (!selectedRelease) return;
    if (item.isCoverMilestone) {
      setIsCoverArtworkModalOpen(true);
      return;
    }
    if (!item.unlocked) {
      onNotify(item.lockReason || "Approve Cover Artwork first to unlock rollout deliverables.", "error");
      return;
    }

    const linkedAudioId = selectedRelease.masterAudioAssetId || selectedRelease.audioAssetId;

    setRequestingKey(item.key);
    try {
      await submitStudioRequest({
        title: `${item.title}: ${selectedRelease.title}`,
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        requestType: item.key,
        releaseId: selectedRelease.id,
        releaseAssetKey: item.key,
        ...(linkedAudioId ? { sourceAudioAssetId: linkedAudioId } : {}),
        deadline: item.targetDate || selectedRelease.releaseDate,
        briefDetails: `${item.rationale}\n\nRelease: "${selectedRelease.title}" (${selectedRelease.releaseType})\nArtist: ${selectedRelease.artistName}\nFormat: ${item.format}\nBrief Guidance: ${item.briefHint}`,
        priority: "high",
        metadata: {
          releaseId: selectedRelease.id,
          releaseTitle: selectedRelease.title,
          releaseAssetKey: item.key,
          ...(linkedAudioId ? { sourceAudioAssetId: linkedAudioId } : {}),
        },
      } as any);

      onNotify(`Commissioned "${item.title}" with KeedoHub Studio.`, "success");
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to request deliverable", "error");
    } finally {
      setRequestingKey(null);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease || !rescheduleDate) return;
    setIsUpdatingLifecycle(true);
    try {
      await rescheduleRelease(selectedRelease.id, rescheduleDate);
      onNotify(
        `Release date updated to ${rescheduleDate}. Upcoming rollout milestones shifted accordingly.`,
        "success"
      );
      setShowRescheduleForm(false);
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to reschedule release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handlePostponeConfirm = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    try {
      await updateRelease(selectedRelease.id, {
        status: "postponed",
        postponedReason: postponeReason.trim() || "Schedule paused pending revised target date",
      } as any);
      onNotify(`Release "${selectedRelease.title}" marked as postponed.`, "info");
      setShowPostponeForm(false);
      setPostponeReason("");
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to postpone release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleCancelRelease = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    try {
      await updateRelease(selectedRelease.id, { status: "cancelled" } as any);
      onNotify(`Release "${selectedRelease.title}" cancelled.`, "info");
      setConfirmCancelOpen(false);
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to cancel release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleResumeRelease = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    try {
      await updateRelease(selectedRelease.id, { status: "planning", postponedReason: "" } as any);
      onNotify(`Release "${selectedRelease.title}" resumed to active planning.`, "success");
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to resume release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease || !editTitle.trim()) return;
    setIsUpdatingLifecycle(true);
    try {
      await updateRelease(selectedRelease.id, {
        title: editTitle.trim(),
        genre: editGenre.trim() || selectedRelease.genre,
        releaseType: editReleaseType,
        songStory: editSongStory.trim(),
        creativeNotes: editCreativeNotes.trim(),
      } as any);
      onNotify(`Release "${editTitle.trim()}" details updated.`, "success");
      setShowEditForm(false);
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to update release details", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const coverJob = releasePlan?.activeJobs.find(
    (j) => j.id === releasePlan?.coverMilestone?.latestJobId
  );

  const handleApproveCover = async () => {
    if (!activeWorkspace?.id || !coverJob?.id) return;
    setIsReviewActionBusy(true);
    try {
      await api.productionJobs.approve(activeWorkspace.id, coverJob.id, {
        note: "Cover artwork approved as Milestone 1 anchor.",
      });
      onNotify("Cover Artwork approved. Downstream rollout deliverables are now unlocked.", "success");
      await refreshWorkspace();
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to approve cover artwork", "error");
    } finally {
      setIsReviewActionBusy(false);
    }
  };

  const handleRequestCoverRevision = async () => {
    if (!activeWorkspace?.id || !coverJob?.id) return;
    if (!revisionReason.trim()) {
      onNotify("Please describe what adjustments you want on the cover artwork.", "error");
      return;
    }
    setIsReviewActionBusy(true);
    try {
      await api.productionJobs.requestRevision(activeWorkspace.id, coverJob.id, {
        reason: revisionReason.trim(),
        requestedChanges: revisionReason.trim(),
      });
      onNotify("Cover revision feedback submitted to KeedoHub Studio.", "success");
      setRevisionReason("");
      setShowRevisionInput(false);
      await refreshWorkspace();
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to submit cover revision", "error");
    } finally {
      setIsReviewActionBusy(false);
    }
  };

  const filteredReleases = releases.filter(
    (r) =>
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.artistName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatDeliverableStatus = (st: ReleaseDeliverableStatus) => {
    switch (st) {
      case "delivered":
        return { label: "Delivered", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" };
      case "approved":
        return { label: "Approved", cls: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30" };
      case "awaiting_review":
        return { label: "Awaiting Review", cls: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30" };
      case "revision_requested":
        return { label: "Revision Requested", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30" };
      case "in_production":
        return { label: "In Production", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" };
      case "requested":
        return { label: "Requested", cls: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30" };
      default:
        return { label: "Suggested", cls: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]" };
    }
  };

  const isPlanSwitching = Boolean(selectedRelease && releasePlan?.releaseId !== selectedRelease.id);
  const showDelayedPlanSkeleton = useDelayedLoading(isLoadingPlan && (!releasePlan || isPlanSwitching), 90);
  const showPlanSkeleton = (isLoadingPlan && isPlanSwitching) || showDelayedPlanSkeleton || (isLoadingWorkspace && releases.length === 0);
  const activeReleasePlan = isPlanSwitching ? null : releasePlan;

  const coverUnlocked = activeReleasePlan?.coverMilestone?.coverUnlocked ?? Boolean(selectedRelease?.coverUrl);
  const completedCount = activeReleasePlan ? activeReleasePlan.stats.delivered + activeReleasePlan.stats.approved : 0;
  const totalCount = activeReleasePlan?.stats.total || 0;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="workspace-page space-y-5 sm:space-y-6 max-w-6xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase mb-1">
            <span className="h-[1px] w-4 bg-[var(--accent-color)]" />
            <span>Artist Release OS</span>
          </div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-[var(--bento-text)]">Releases &amp; Asset Kits</h1>
          <p className="text-xs md:text-sm text-[var(--bento-muted)]">
            Lock your Cover Artwork anchor first, then commission DNA-calibrated rollout deliverables with KeedoHub Studio.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3">
          {selectedRelease && selectedRelease.status !== "cancelled" && (
            <button
              onClick={() => setIsCoverArtworkModalOpen(true)}
              className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] px-3 sm:px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap min-h-[40px]"
            >
              <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
              <span className="sm:hidden">Cover Art</span>
              <span className="hidden sm:inline">Request Cover Artwork</span>
            </button>
          )}
          <button
            onClick={() => setIsNewReleaseModalOpen(true)}
            className={`bg-theme-accent flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap min-h-[40px] ${
              !(selectedRelease && selectedRelease.status !== "cancelled") ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New Release</span>
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* Left Column: Releases List (2-column grid on mobile, single stacked column on lg+) */}
        <div className="lg:col-span-1 space-y-3 sm:space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-[var(--bento-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search releases..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] pl-9 pr-4 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          {isLoadingWorkspace && releases.length === 0 ? (
            <ReleasesListGridSkeleton count={4} />
          ) : filteredReleases.length === 0 ? (
            <div className="bento-card border-dashed p-6 sm:p-8 text-center space-y-3">
              <Music className="w-8 h-8 text-[var(--bento-subtle)] mx-auto" />
              <p className="text-xs text-[var(--bento-muted)]">No releases registered yet.</p>
              <button
                onClick={() => setIsNewReleaseModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-85 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Release</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
              {filteredReleases.map((release) => {
                const isSelected = selectedRelease?.id === release.id;
                const singleReleaseSpan = filteredReleases.length === 1 ? "col-span-2 lg:col-span-1" : "";
                return (
                  <div
                    key={release.id}
                    onClick={() => setSelectedReleaseId(release.id)}
                    className={`group relative rounded-2xl border p-2.5 sm:p-3.5 transition-all cursor-pointer min-w-0 ${singleReleaseSpan} ${
                      isSelected
                        ? "border-[var(--accent-border)] bg-[var(--accent-light)] shadow-sm"
                        : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)]"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0">
                      <div className="relative w-full aspect-square sm:w-14 sm:h-14 sm:aspect-auto rounded-xl bg-[var(--bento-elevated)] overflow-hidden shrink-0 border border-[var(--bento-border)]">
                        <ProgressiveArtworkImage
                          src={release.coverUrl}
                          alt={release.title}
                          fallback={<Disc3 className="w-6 h-6" />}
                        />
                        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase">
                          {release.releaseType || "Single"}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 min-w-0">
                          <h3 className="text-xs font-bold text-[var(--bento-text)] truncate">
                            {release.title}
                          </h3>
                          <span
                            className={`rounded-md px-1.5 sm:px-2 py-0.5 text-[9px] font-mono font-bold shrink-0 w-fit capitalize border ${
                              release.status === "cancelled"
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                : release.status === "postponed"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                : release.status === "released"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]"
                            }`}
                          >
                            {String(release.status || "planning").replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--bento-muted)] truncate">
                          {release.artistName}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[var(--bento-subtle)]">
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>{release.releaseDate || "TBA"}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{release.genre || "Music"}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 2 Columns: Release Plan, Cover Milestone 1 & Lifecycle */}
        <div className="lg:col-span-2 space-y-6">
          {selectedRelease ? (
            <div className="space-y-6">
              {/* Warnings Banner */}
              {activeReleasePlan && activeReleasePlan.warnings.length > 0 && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-1">
                  {activeReleasePlan.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                      <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Release Header Dossier */}
              <div className="bento-card p-4 sm:p-6 md:p-8 relative overflow-hidden">
                {(activeReleasePlan?.coverMilestone?.coverUrl || selectedRelease.coverUrl) && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-15">
                    <img
                      src={activeReleasePlan?.coverMilestone?.coverUrl || selectedRelease.coverUrl}
                      alt=""
                      className="w-full h-full object-cover blur-3xl scale-110"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[var(--bento-card)] via-[var(--bento-card)]/90 to-[var(--bento-card)]/75" />
                  </div>
                )}
                <div className="relative z-10 flex flex-col sm:flex-row gap-4 sm:gap-6 items-start">
                  <div className="w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] overflow-hidden shrink-0 relative group shadow-sm">
                    <ProgressiveArtworkImage
                      src={activeReleasePlan?.coverMilestone?.coverUrl || selectedRelease.coverUrl}
                      alt={selectedRelease.title}
                      fallback={
                        <div className="flex flex-col items-center justify-center p-2 sm:p-3 text-center">
                          <Disc3 className="w-7 h-7 sm:w-8 sm:h-8 mb-1" />
                          <span className="text-[10px] leading-tight">
                            {activeReleasePlan?.coverMilestone?.label || "Cover Pending"}
                          </span>
                        </div>
                      }
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-3 w-full">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 font-mono text-[10px]">
                      <span className="rounded-md bg-[var(--accent-light)] border border-[var(--accent-border)] px-2 py-0.5 font-bold text-[var(--accent-pill-text)] uppercase">
                        {selectedRelease.releaseType || "Single"}
                      </span>
                      <span className="text-[var(--bento-subtle)]">·</span>
                      <span className="font-semibold text-[var(--bento-muted)]">
                        {selectedRelease.genre || "Genre Not Set"}
                      </span>
                      <span className="text-[var(--bento-subtle)]">·</span>
                      <span className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        Release Date: {selectedRelease.releaseDate || "TBA"}
                        {activeReleasePlan?.daysUntilRelease !== null && activeReleasePlan?.daysUntilRelease !== undefined
                          ? ` (${activeReleasePlan.daysUntilRelease >= 0 ? `T-${activeReleasePlan.daysUntilRelease}d` : `T+${Math.abs(activeReleasePlan.daysUntilRelease)}d`})`
                          : ""}
                      </span>
                      {selectedRelease.previousReleaseDate && (
                        <span className="text-[var(--bento-subtle)]">
                          (Moved from {selectedRelease.previousReleaseDate})
                        </span>
                      )}
                    </div>

                    <h2 className="text-xl md:text-2xl font-bold text-[var(--bento-text)]">
                      {selectedRelease.title}
                    </h2>
                    <p className="text-xs text-[var(--bento-muted)]">
                      By <span className="text-[var(--bento-text)] font-medium">{selectedRelease.artistName}</span>
                      {selectedRelease.featuredArtists && selectedRelease.featuredArtists.length > 0 && (
                        <span> ft. {selectedRelease.featuredArtists.join(", ")}</span>
                      )}
                    </p>

                    {/* Schedule / Lifecycle Action Row */}
                    {selectedRelease.status !== "cancelled" && (
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1">
                        <button
                          onClick={() => {
                            setEditTitle(selectedRelease.title || "");
                            setEditGenre(selectedRelease.genre || "");
                            setEditReleaseType(selectedRelease.releaseType || "Single");
                            setEditSongStory(selectedRelease.songStory || "");
                            setEditCreativeNotes(selectedRelease.creativeNotes || "");
                            setShowEditForm((v) => !v);
                            setShowRescheduleForm(false);
                            setShowPostponeForm(false);
                            setConfirmCancelOpen(false);
                          }}
                          className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-2.5 py-2 sm:py-1 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                        >
                          <span>Edit Details</span>
                        </button>
                        <button
                          onClick={() => {
                            setRescheduleDate(selectedRelease.releaseDate || "");
                            setShowRescheduleForm((v) => !v);
                            setShowEditForm(false);
                            setShowPostponeForm(false);
                            setConfirmCancelOpen(false);
                          }}
                          className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-2.5 py-2 sm:py-1 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3 shrink-0" />
                          <span>Reschedule Date</span>
                        </button>
                        {selectedRelease.status === "postponed" ? (
                          <button
                            onClick={handleResumeRelease}
                            disabled={isUpdatingLifecycle}
                            className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-2 sm:py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Resume Planning</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setShowPostponeForm((v) => !v);
                              setShowEditForm(false);
                              setShowRescheduleForm(false);
                              setConfirmCancelOpen(false);
                            }}
                            className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-2 sm:py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer whitespace-nowrap"
                          >
                            <PauseCircle className="w-3 h-3 shrink-0" />
                            <span>Postpone</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setConfirmCancelOpen((v) => !v);
                            setShowEditForm(false);
                            setShowRescheduleForm(false);
                            setShowPostponeForm(false);
                          }}
                          className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-2 sm:py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer whitespace-nowrap"
                        >
                          <XCircle className="w-3 h-3 shrink-0" />
                          <span>Cancel Release</span>
                        </button>
                      </div>
                    )}

                    {/* Inline Edit Release Form */}
                    {showEditForm && (
                      <form onSubmit={handleEditSubmit} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2.5 pt-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            required
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Release title"
                            className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                          />
                          <select
                            value={editReleaseType}
                            onChange={(e) => setEditReleaseType(e.target.value)}
                            className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                          >
                            <option value="Single">Single</option>
                            <option value="EP">EP</option>
                            <option value="Album">Album</option>
                            <option value="Mixtape">Mixtape</option>
                            <option value="Remix">Remix</option>
                            <option value="Deluxe">Deluxe</option>
                          </select>
                          <input
                            type="text"
                            value={editGenre}
                            onChange={(e) => setEditGenre(e.target.value)}
                            placeholder="Genre"
                            className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={editSongStory}
                          onChange={(e) => setEditSongStory(e.target.value)}
                          placeholder="Song narrative & creative story"
                          className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowEditForm(false)}
                            className="rounded-lg bg-[var(--bento-elevated)] px-3 py-1.5 text-xs text-[var(--bento-muted)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isUpdatingLifecycle}
                            className="bg-theme-accent rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {isUpdatingLifecycle ? "Saving..." : "Save Changes"}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Inline Reschedule Form */}
                    {showRescheduleForm && (
                      <form onSubmit={handleRescheduleSubmit} className="flex flex-wrap items-center gap-2 pt-2">
                        <input
                          type="date"
                          required
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                        />
                        <button
                          type="submit"
                          disabled={isUpdatingLifecycle}
                          className="bg-theme-accent rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isUpdatingLifecycle ? "Saving..." : "Apply New Date"}
                        </button>
                      </form>
                    )}

                    {/* Inline Postpone Form */}
                    {showPostponeForm && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <input
                          type="text"
                          value={postponeReason}
                          onChange={(e) => setPostponeReason(e.target.value)}
                          placeholder="Optional reason (e.g. awaiting sample clearance)"
                          className="flex-1 min-w-[200px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                        />
                        <button
                          type="button"
                          onClick={handlePostponeConfirm}
                          disabled={isUpdatingLifecycle}
                          className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          Confirm Postpone
                        </button>
                      </div>
                    )}

                    {/* Inline Cancel Confirmation */}
                    {confirmCancelOpen && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-rose-800 dark:text-rose-200">
                          Cancelling blocks new studio commissions while preserving delivered assets. Confirm?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmCancelOpen(false)}
                            className="rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1 text-xs text-[var(--bento-text)] cursor-pointer"
                          >
                            Keep Release
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelRelease}
                            disabled={isUpdatingLifecycle}
                            className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            Confirm Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {selectedRelease.songStory && (
                  <div className="relative z-10 mt-4 rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3 text-xs text-[var(--bento-text)]">
                    <span className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase block mb-1">
                      Song Narrative &amp; Context
                    </span>
                    <p className="line-clamp-2 italic text-[var(--bento-muted)]">
                      "{selectedRelease.songStory}"
                    </p>
                  </div>
                )}
              </div>

              {/* Private Master Audio Card */}
              <div className="bento-card p-5 md:p-6 space-y-4">
                <input
                  ref={audioFileInputRef}
                  type="file"
                  accept=".mp3,.wav,.flac,.m4a,.aac,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/aac"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleMasterAudioUpload(file);
                  }}
                />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <FileAudio className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--bento-muted)]">
                        Private Release Master Audio
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-0.5 text-[10px] font-mono font-semibold text-[var(--bento-subtle)]">
                        <Lock className="w-2.5 h-2.5" />
                        Workspace Private
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)]">
                      {selectedRelease.masterAudioName || (selectedRelease.masterAudioAssetId || selectedRelease.audioAssetId ? "Master Track Attached" : "Upload Release Master Track")}
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Stored securely in private workspace storage with signed playback. Supports .mp3, .wav, .flac, .m4a, and .aac (up to 50 MB).
                    </p>
                  </div>

                  {selectedRelease.status !== "cancelled" && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={audioUploading}
                        onClick={() => audioFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {audioUploading
                            ? `Uploading ${audioUploadProgress}%`
                            : selectedRelease.masterAudioAssetId || selectedRelease.audioAssetId
                            ? "Replace Master"
                            : "Upload Master"}
                        </span>
                      </button>

                      {(selectedRelease.masterAudioAssetId || selectedRelease.audioAssetId) && (
                        <>
                          {!audioStreamUrl && (
                            <button
                              type="button"
                              disabled={audioStreamLoading}
                              onClick={handleLoadAudioPlayback}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>{audioStreamLoading ? "Authorizing..." : "Listen"}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmAudioDelete((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {audioUploading && (
                  <div className="space-y-1">
                    <div className="w-full h-2 rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent-color)] transition-all duration-200"
                        style={{ width: `${audioUploadProgress}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Validating audio signature and storing privately ({audioUploadProgress}%)...
                    </p>
                  </div>
                )}

                {audioError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                    <span>{audioError}</span>
                    <button
                      type="button"
                      onClick={() => audioFileInputRef.current?.click()}
                      className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Try Another File
                    </button>
                  </div>
                )}

                {(selectedRelease.masterAudioAssetId || selectedRelease.audioAssetId) && (
                  <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-light)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-pill-text)]">
                          {selectedRelease.masterAudioFormat || "AUDIO"}
                        </span>
                        <span className="font-semibold text-[var(--bento-text)]">
                          {selectedRelease.masterAudioName || "Master Audio Track"}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-[var(--bento-muted)] tabular-nums">
                        <span>{formatAudioBytes(selectedRelease.masterAudioSizeBytes)}</span>
                        {selectedRelease.masterAudioUploadedAt && (
                          <span>
                            Uploaded {new Date(selectedRelease.masterAudioUploadedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    {audioStreamUrl && (
                      <div className="pt-1 space-y-1">
                        <audio
                          controls
                          preload="metadata"
                          src={audioStreamUrl}
                          className="w-full h-9"
                        />
                        <p className="text-[10px] text-[var(--bento-subtle)]">
                          Signed private session stream active. Can be attached directly to Motion Visualizers and Studio Requests.
                        </p>
                      </div>
                    )}

                    {confirmAudioDelete && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-rose-800 dark:text-rose-200">
                          Remove this master track from the release? Any completed studio brief keeps an archived reference.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmAudioDelete(false)}
                            className="rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1 text-xs text-[var(--bento-text)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={audioBusyRemove}
                            onClick={handleRemoveMasterAudio}
                            className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            {audioBusyRemove ? "Removing..." : "Confirm Remove"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Cover Artwork Milestone 1 Gate Card */}
              <div
                className={`rounded-3xl border p-4 sm:p-6 space-y-4 ${
                  coverUnlocked
                    ? "border-emerald-500/30 bg-emerald-500/10"
                    : "border-[var(--accent-border)] bg-[var(--bento-card)]"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {coverUnlocked ? (
                        <Unlock className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                      ) : (
                        <Lock className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      )}
                      <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--bento-muted)]">
                        Milestone 1 · Cover Artwork Anchor
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[var(--bento-text)]">
                      {releasePlan?.coverMilestone?.label || (coverUnlocked ? "Cover Artwork Unlocked" : "Cover Artwork Required First")}
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      {releasePlan?.coverMilestone?.summary ||
                        "Cover artwork anchors the visual direction for all downstream motion, social, and press deliverables."}
                    </p>
                  </div>

                  {!coverUnlocked && selectedRelease.status !== "cancelled" && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {releasePlan?.coverMilestone?.status === "awaiting_review" && coverJob ? (
                        <>
                          <button
                            onClick={handleApproveCover}
                            disabled={isReviewActionBusy}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>Approve Cover</span>
                          </button>
                          <button
                            onClick={() => setShowRevisionInput((v) => !v)}
                            disabled={isReviewActionBusy}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Request Revision</span>
                          </button>
                        </>
                      ) : releasePlan?.coverMilestone?.status === "not_requested" ? (
                        <button
                          onClick={() => setIsCoverArtworkModalOpen(true)}
                          className="bg-theme-accent inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Commission Cover Artwork</span>
                        </button>
                      ) : (
                        <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[11px] font-mono font-bold text-amber-700 dark:text-amber-300">
                          Studio Working · {releasePlan?.coverMilestone?.status?.replace(/_/g, " ")}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Client Review Preview & Revision Box */}
                {coverJob && (releasePlan?.coverMilestone?.status === "awaiting_review" || releasePlan?.coverMilestone?.status === "revision_requested") && (
                  <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
                    {coverJob.clientVisibleNotes && (
                      <p className="text-xs text-[var(--bento-text)] bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-xl px-3 py-2">
                        Studio Note: {coverJob.clientVisibleNotes}
                      </p>
                    )}
                    <p className="text-[11px] font-bold text-[var(--bento-muted)] uppercase tracking-wider">
                      Client Review Proofs ({releasePlan.coverMilestone.clientReviewVersionsCount})
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                      {coverJob.deliverables.flatMap((d) =>
                        (d.versions || []).map((v) => (
                          <div key={v.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0">
                            {v.previewUrl && (
                              <div className="w-full aspect-square sm:w-14 sm:h-14 sm:aspect-auto rounded-lg overflow-hidden border border-[var(--bento-border)] shrink-0">
                                <ProgressiveArtworkImage
                                  src={v.previewUrl}
                                  alt={v.title}
                                  fallback={<Disc3 className="w-5 h-5" />}
                                />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[var(--bento-text)] truncate">{v.title}</p>
                              <p className="text-[10px] text-[var(--bento-muted)] line-clamp-1">
                                Version v{v.versionNumber} ·{" "}
                                {releasePlan?.coverMilestone.status === "revision_requested"
                                  ? "Revision requested with Studio"
                                  : "Ready for review"}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {showRevisionInput && releasePlan.coverMilestone.status === "awaiting_review" && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--bento-border)]">
                        <input
                          type="text"
                          value={revisionReason}
                          onChange={(e) => setRevisionReason(e.target.value)}
                          placeholder="Describe revisions (e.g. brighter title contrast, remove border)..."
                          className="flex-1 min-w-[220px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                        <button
                          onClick={handleRequestCoverRevision}
                          disabled={isReviewActionBusy}
                          className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          Submit Revision
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Release Asset Kit / Rollout Timeline */}
              <div className="bento-card p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <Layers className="w-5 h-5 text-[var(--accent-pill-text)] shrink-0" />
                      <span>Release Rollout Deliverables</span>
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      {activeReleasePlan
                        ? `Calibrated to ${activeReleasePlan.personalizationContext.genre} · Plan allowance: ${activeReleasePlan.entitlementContext.revisionLimit} revision cycles/request`
                        : "Syncing server release plan..."}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[var(--bento-muted)] tabular-nums shrink-0">
                    <span className="font-mono font-bold text-[var(--bento-text)]">{completedCount}/{totalCount}</span>
                    <span>Approved or Delivered ({pct}%)</span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      coverUnlocked ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {showPlanSkeleton ? (
                  <DeliverablesGridSkeleton count={4} />
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-1">
                      {(activeReleasePlan?.deliverables || [])
                        .slice(0, visibleDeliverablesCount)
                        .map((item) => {
                          const badge = formatDeliverableStatus(item.status);
                          const isLocked = !item.unlocked;
                          const isDone = item.status === "delivered" || item.status === "approved";
                          const isBusy = requestingKey === item.key;
                          const previewAsset = item.deliveredAssets?.[0];
                          const previewImgUrl =
                            (previewAsset &&
                              ((previewAsset.metadata?.previewUrl as string | undefined) ||
                                previewAsset.url)) ||
                            (item.isCoverMilestone ? activeReleasePlan?.coverMilestone?.coverUrl : "");

                          return (
                            <div
                              key={item.key}
                              className={`rounded-xl sm:rounded-2xl border p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
                                isLocked
                                  ? "border-[var(--bento-border)] bg-[var(--bento-bg)] opacity-85"
                                  : "border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)]"
                              }`}
                            >
                              {previewImgUrl && (
                                <div className="h-20 sm:h-28 w-full rounded-lg sm:rounded-xl overflow-hidden border border-[var(--bento-border)] bg-[var(--bento-elevated)]">
                                  <ProgressiveArtworkImage
                                    src={previewImgUrl}
                                    alt={item.title}
                                    fallback={<Layers className="w-5 h-5" />}
                                  />
                                </div>
                              )}
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2 min-w-0">
                                <div className="min-w-0">
                                  <div className="flex items-start sm:items-center gap-1.5">
                                    {isLocked && (
                                      <Lock className="w-3 h-3 text-[var(--bento-subtle)] shrink-0 mt-0.5 sm:mt-0" />
                                    )}
                                    <h4 className="text-[11px] sm:text-xs font-bold text-[var(--bento-text)] line-clamp-2 sm:truncate leading-snug">
                                      {item.title}
                                    </h4>
                                  </div>
                                  <p className="text-[9px] sm:text-[10px] text-[var(--bento-subtle)] mt-0.5 line-clamp-1">
                                    {item.offsetLabel} {item.targetDate ? `· ${item.targetDate}` : ""} · {item.format}
                                  </p>
                                </div>
                                <span
                                  className={`rounded-md px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold border shrink-0 w-fit ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                              </div>

                              <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                                {isLocked && item.lockReason ? item.lockReason : item.rationale}
                              </p>

                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pt-2 border-t border-[var(--bento-border)] min-w-0">
                                <span className="text-[9px] sm:text-[10px] text-[var(--bento-subtle)] truncate max-w-full sm:max-w-[60%]">
                                  {item.entitlementNote}
                                </span>

                                {item.status === "delivered" ? (
                                  <button
                                    onClick={() => onNavigateSection?.("library")}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1.5 sm:py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:opacity-85 cursor-pointer shrink-0 whitespace-nowrap min-h-[34px] sm:min-h-0"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Library</span>
                                  </button>
                                ) : isDone || item.status === "in_production" || item.status === "requested" || item.status === "awaiting_review" || item.status === "revision_requested" ? (
                                  <button
                                    onClick={() => onNavigateSection?.("requests")}
                                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1.5 sm:py-1 text-[10px] font-bold text-[var(--bento-text)] hover:opacity-85 cursor-pointer shrink-0 whitespace-nowrap min-h-[34px] sm:min-h-0"
                                  >
                                    Track Job
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleRequestDeliverable(item)}
                                    disabled={isLocked || isBusy}
                                    title={item.lockReason}
                                    className={`w-full sm:w-auto inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 sm:py-1 text-[10px] font-bold border transition-colors shrink-0 whitespace-nowrap min-h-[34px] sm:min-h-0 ${
                                      isLocked
                                        ? "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-subtle)] cursor-not-allowed"
                                        : "bg-[var(--bento-card)] hover:bg-[var(--accent-light)] border-[var(--bento-border)] hover:border-[var(--accent-border)] text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] cursor-pointer"
                                    }`}
                                  >
                                    {isBusy ? "Requesting..." : isLocked ? "Locked" : "Request"}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {/* Progressive Loading Tail Sentinel + Manual Expand */}
                    {totalDeliverables > visibleDeliverablesCount && (
                      <div ref={loadMoreSentinelRef} className="space-y-2.5 pt-1">
                        <DeliverablesGridSkeleton
                          count={Math.min(2, totalDeliverables - visibleDeliverablesCount)}
                        />
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => setVisibleDeliverablesCount(totalDeliverables)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                          >
                            <span>Load Remaining Deliverables ({totalDeliverables - visibleDeliverablesCount})</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Grounded AI Strategy Guidance — Decoupled Progressive Load */}
                {isLoadingRecommendations && !aiRecommendations ? (
                  <ReleaseStrategySkeleton />
                ) : (
                  aiRecommendations && (
                    <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
                          <span className="text-xs font-bold text-[var(--bento-text)]">
                            Grounded Release Strategy
                          </span>
                        </div>
                        <span className="text-[10px] text-[var(--bento-subtle)]">
                          {aiRecommendations.groundedFactsUsed.platforms.join(" · ")}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--bento-muted)]">{aiRecommendations.focusPriority}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {aiRecommendations.creativeAngles.map((ang, idx) => (
                          <div key={idx} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 space-y-1">
                            <span className="text-[10px] font-bold text-[var(--accent-pill-text)] uppercase">{ang.stage}</span>
                            <p className="text-[11px] text-[var(--bento-text)]">{ang.angle}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )}

                <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    <p className="text-xs text-[var(--bento-muted)]">
                      Delivered release masters are organized automatically inside{" "}
                      <span className="font-bold text-[var(--bento-text)]">Library</span> under this release.
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigateSection?.("library")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer shrink-0 self-start sm:self-auto whitespace-nowrap"
                  >
                    <span>View in Library</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : isLoadingWorkspace ? (
            <div className="bento-card p-4 sm:p-6 md:p-8 space-y-5">
              <DeliverablesGridSkeleton count={4} />
            </div>
          ) : (
            <div className="bento-card p-8 sm:p-12 text-center space-y-4">
              <Disc3 className="w-12 h-12 text-[var(--bento-subtle)] mx-auto" />
              <h3 className="text-lg font-bold text-[var(--bento-text)]">Select or Create a Release</h3>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                Register your upcoming Single, EP, Album, or Mixtape and begin with Cover Artwork Milestone 1.
              </p>
              <button
                onClick={() => setIsNewReleaseModalOpen(true)}
                className="bg-theme-accent inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Release</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* New Release Modal */}
      {isNewReleaseModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Create New Release"
        >
          <div className="relative w-full max-w-3xl rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 md:p-8 shadow-2xl space-y-6 my-8">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                  <span className="h-[1px] w-4 bg-[var(--accent-color)]" />
                  <span>NEW RELEASE DOSSIER</span>
                </div>
                <h2 className="text-xl md:text-2xl font-bold text-[var(--bento-text)]">Create New Release</h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Register release details and target date. Cover Artwork unlocks downstream rollout kits.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsNewReleaseModalOpen(false)}
                className="rounded-xl p-2 text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRelease} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Release Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Midnight Waves"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Primary Artist Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newArtist}
                    onChange={(e) => setNewArtist(e.target.value)}
                    placeholder="e.g. KAYDO"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-sm text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Release Type *
                  </label>
                  <select
                    value={newReleaseType}
                    onChange={(e) => setNewReleaseType(e.target.value)}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  >
                    <option value="Single">Single</option>
                    <option value="EP">EP</option>
                    <option value="Album">Album</option>
                    <option value="Mixtape">Mixtape</option>
                    <option value="Remix">Remix</option>
                    <option value="Deluxe">Deluxe</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Target Release Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={newReleaseDate}
                    onChange={(e) => setNewReleaseDate(e.target.value)}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Genre *
                  </label>
                  <input
                    type="text"
                    required
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    placeholder="e.g. Afrobeats, Alté"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Featured Artists (Optional)
                  </label>
                  <input
                    type="text"
                    value={newFeaturedArtists}
                    onChange={(e) => setNewFeaturedArtists(e.target.value)}
                    placeholder="Comma-separated"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Producer
                  </label>
                  <input
                    type="text"
                    value={newProducer}
                    onChange={(e) => setNewProducer(e.target.value)}
                    placeholder="e.g. Studio Producer"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Songwriter(s)
                  </label>
                  <input
                    type="text"
                    value={newSongwriter}
                    onChange={(e) => setNewSongwriter(e.target.value)}
                    placeholder="e.g. Primary Songwriter"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Song Story & Narrative
                  </label>
                  <textarea
                    rows={2}
                    value={newSongStory}
                    onChange={(e) => setNewSongStory(e.target.value)}
                    placeholder="What inspired the track? What story does it communicate?"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Lyrics / Hook Excerpt
                  </label>
                  <textarea
                    rows={2}
                    value={newLyrics}
                    onChange={(e) => setNewLyrics(e.target.value)}
                    placeholder="Key lyrics to feature in lyric visuals, canvas, and quote cards"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Streaming Link (if already uploaded)
                  </label>
                  <input
                    type="text"
                    value={newStreamingLink}
                    onChange={(e) => setNewStreamingLink(e.target.value)}
                    placeholder="https://open.spotify.com/..."
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Pre-Save Link
                  </label>
                  <input
                    type="text"
                    value={newPreSaveLink}
                    onChange={(e) => setNewPreSaveLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Reference Image URLs
                  </label>
                  <textarea
                    rows={2}
                    value={newReferenceImages}
                    onChange={(e) => setNewReferenceImages(e.target.value)}
                    placeholder="https://... (one URL per line)"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                    Creative Notes for KeedoHub Designers
                  </label>
                  <textarea
                    rows={2}
                    value={newCreativeNotes}
                    onChange={(e) => setNewCreativeNotes(e.target.value)}
                    placeholder="Specific ideas, typography requirements, or rollout notes"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[var(--bento-text)]">
                      Private Master Audio (Optional)
                    </label>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Attach .mp3, .wav, .flac, .m4a, or .aac directly to this release. Stored privately for workspace playback and studio briefs.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{newAudioFile ? "Change Track" : "Select Audio"}</span>
                    <input
                      type="file"
                      accept=".mp3,.wav,.flac,.m4a,.aac,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/aac"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        if (file) {
                          const err = validateClientAudioFile(file);
                          if (err) {
                            onNotify(err, "error");
                            return;
                          }
                        }
                        setNewAudioFile(file);
                      }}
                    />
                  </label>
                </div>
                {newAudioFile && (
                  <div className="flex items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-1.5 text-xs">
                    <span className="truncate font-semibold text-[var(--bento-text)]">
                      {newAudioFile.name} ({formatAudioBytes(newAudioFile.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewAudioFile(null)}
                      className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer ml-2"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--bento-border)]">
                <button
                  type="button"
                  onClick={() => setIsNewReleaseModalOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-xs font-bold text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-theme-accent flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? "Creating..." : "Create Release"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cover Artwork Request Modal */}
      <RequestCoverArtworkModal
        isOpen={isCoverArtworkModalOpen}
        onClose={() => setIsCoverArtworkModalOpen(false)}
        releaseId={selectedRelease?.id}
        releaseTitle={selectedRelease?.title}
        onNotify={onNotify}
        onSuccess={loadReleasePlanAndStrategy}
      />
    </div>
  );
}
