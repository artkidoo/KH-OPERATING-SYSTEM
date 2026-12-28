import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  Plus,
  Calendar,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Disc3,
  Search,
  PauseCircle,
  RefreshCw,
  ShieldCheck,
  MessageSquare,
  Upload,
  Play,
  Square,
  FileAudio,
  Archive,
  Edit3,
  Sparkles,
  Clock,
  Check,
  Image as ImageIcon,
  MoreHorizontal,
  X,
  Trash2,
  Music,
  Link2,
} from "lucide-react";
import {
  ArtistReleasePlan,
  Release,
  ReleaseTrack,
} from "../../types";
import {
  ReleasesListGridSkeleton,
} from "../skeletons/ModuleSkeletons";
import { ReleaseCampaignKitPanel } from "./ReleaseCampaignKitPanel";
import { resolveCanonicalReleaseCover } from "../../utils/canonicalCover";
import { GenreSelector } from "./GenreSelector";
import {
  computeFactualReleaseReadiness,
  DISTRIBUTION_STATUS_OPTIONS,
  normalizeDistributionStatus,
} from "../../utils/releaseOperations";
import { AttentionBeacon } from "./AttentionBeacon";
import { evaluateReleaseCampaignPrerequisites } from "../../utils/releaseCampaignPrerequisites";
import {
  AudioUploadStage,
  validateAudioFileForUpload,
} from "../../utils/audioUploadClient";

function formatAudioUploadStageLabel(stage: AudioUploadStage | null): string {
  switch (stage) {
    case "validating":
      return "Validating audio file...";
    case "presigning":
      return "Preparing direct storage upload...";
    case "uploading":
      return "Uploading audio to secure storage...";
    case "completing":
      return "Verifying audio file & saving release...";
    case "completed":
      return "Audio verified and saved";
    case "failed":
      return "Upload failed";
    default:
      return "Uploading audio...";
  }
}

type ReleaseStatusFilter = "all" | "draft" | "upcoming" | "active" | "released" | "archived";

export function hasReleaseCoreAudio(release: Release): boolean {
  return Boolean(
    (Array.isArray(release.tracks) && release.tracks.length > 0) ||
      release.masterAudioAssetId ||
      release.audioAssetId
  );
}

export function hasReleaseCover(release: Release): boolean {
  return Boolean(release.coverUrl || release.coverAssetId);
}

export function getLifecycleInfo(release: Release): {
  filterKey: Exclude<ReleaseStatusFilter, "all">;
  label: string;
  cls: string;
} {
  if (release.archived || release.status === "archived") {
    return {
      filterKey: "archived",
      label: "Archived",
      cls: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
    };
  }
  if (release.status === "cancelled") {
    return {
      filterKey: "archived",
      label: "Cancelled",
      cls: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    };
  }
  if (release.status === "released") {
    return {
      filterKey: "released",
      label: "Released",
      cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    };
  }
  if (release.status === "postponed") {
    return {
      filterKey: "draft",
      label: "Postponed",
      cls: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    };
  }

  const hasCover = hasReleaseCover(release);
  const hasAudio = hasReleaseCoreAudio(release);
  const hasDate = Boolean(release.releaseDate);
  const isCoverAwaitingReview = !hasCover && release.coverStatus === "awaiting_review";
  const isCoverInStudio =
    !hasCover &&
    (release.coverStatus === "requested" ||
      release.coverStatus === "in_production" ||
      release.coverStatus === "revision_requested");

  if (isCoverAwaitingReview) {
    return {
      filterKey: "draft",
      label: "In Review",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    };
  }
  if (!hasCover) {
    return {
      filterKey: "draft",
      label: isCoverInStudio ? "Awaiting Cover" : "Needs Cover",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    };
  }
  if (!hasAudio) {
    return {
      filterKey: "draft",
      label: "Needs Audio",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    };
  }

  const pkg = release.campaignPackage;
  if (pkg && !pkg.delivered && pkg.status === "pending_founder_review") {
    return {
      filterKey: "active",
      label: "In Review",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    };
  }

  if (release.status === "ready" || release.status === "ready-to-distribute") {
    if (hasCover && hasAudio && hasDate) {
      return {
        filterKey: "active",
        label: "Ready",
        cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      };
    }
    return {
      filterKey: "draft",
      label: "Draft",
      cls: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]",
    };
  }

  if (release.status === "in_production" || release.status === "in-production" || release.status === "rollout_active") {
    return {
      filterKey: "active",
      label: "In Progress",
      cls: "bg-sky-500/15 text-sky-400 border-sky-500/30",
    };
  }

  if (hasDate && hasCover && hasAudio) {
    return {
      filterKey: "upcoming",
      label: "Scheduled",
      cls: "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)]",
    };
  }

  return {
    filterKey: "draft",
    label: "Draft",
    cls: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]",
  };
}

export function getReleaseReadinessProgress(release: Release): {
  completed: number;
  total: number;
  pct: number;
  criteria: Array<{ label: string; complete: boolean }>;
} {
  const hasStreamingOrDsp = Boolean(
    release.smartLinkUrl ||
      release.preSaveUrl ||
      release.streamingLink ||
      release.preSaveLink ||
      Object.values(release.dspLinks || {}).some((v) => Boolean(v)) ||
      Object.values(release.smartLinks || {}).some((v) => Boolean(v))
  );
  const criteria = [
    { label: "Release date", complete: Boolean(release.releaseDate) },
    { label: "Cover artwork", complete: hasReleaseCover(release) },
    { label: "Master audio", complete: hasReleaseCoreAudio(release) },
    {
      label: "Streaming links",
      complete: hasStreamingOrDsp,
    },
    { label: "Public release page", complete: Boolean(release.publicEnabled) },
  ];
  const completed = criteria.filter((c) => c.complete).length;
  return {
    criteria,
    completed,
    total: criteria.length,
    pct: Math.round((completed / criteria.length) * 100),
  };
}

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
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="w-full h-full flex items-center justify-center bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
        role="img"
        aria-label={`${alt} cover frame`}
      >
        {fallback || <Disc3 className="w-6 h-6" />}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[var(--bento-elevated)]">
      {!loaded && <div className="absolute inset-0 skeleton-shimmer motion-reduce:animate-none" />}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading="eager"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${className} transition-opacity duration-200 ${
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
    releases: contextReleases,
    assets,
    artistDNA,
    activeReleaseId,
    setActiveReleaseId,
    workspaceNavIntent,
    isLoading: isLoadingWorkspace,
    updateRelease,
    rescheduleRelease,
    deleteRelease,
    archiveRelease,
    cancelRelease,
    submitStudioRequest,
    refreshWorkspace,
  } = useWorkspace();
  const { activeWorkspace, isDemo } = useAuth();

  const dnaArtistName =
    artistDNA?.stageName?.trim() ||
    artistDNA?.artistName?.trim() ||
    activeWorkspace?.name ||
    "";
  const dnaGenre =
    artistDNA?.primaryGenre?.trim() ||
    artistDNA?.genre?.trim() ||
    activeWorkspace?.genreOrNiche ||
    "";
  const dnaSecondaryGenres: string[] = Array.isArray(artistDNA?.secondaryGenres)
    ? artistDNA.secondaryGenres
    : Array.isArray(artistDNA?.subgenres)
    ? artistDNA.subgenres
    : [];

  // Include archived releases for full release catalog browsing
  const [allWorkspaceReleases, setAllWorkspaceReleases] = useState<Release[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  // Canonical list vs detail mode
  const [viewMode, setViewMode] = useState<"list" | "detail">(() =>
    workspaceNavIntent?.releaseId ? "detail" : "list"
  );
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(
    workspaceNavIntent?.releaseId || activeReleaseId || null
  );
  const [showManageMenu, setShowManageMenu] = useState(false);
  const manageMenuRef = useRef<HTMLDivElement | null>(null);

  // Consolidated Launch & Plan State
  const [releasePlan, setReleasePlan] = useState<ArtistReleasePlan | null>(null);
  const activeFetchSeqRef = useRef(0);

  // Lifecycle & Deletion modals
  const [showEditForm, setShowEditForm] = useState(false);
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [showPostponeForm, setShowPostponeForm] = useState(false);
  const [postponeReason, setPostponeReason] = useState("");
  const [lifecycleModalMode, setLifecycleModalMode] = useState<
    null | "remove" | "requires_cancellation" | "archive_only"
  >(null);
  const [lifecycleErrorNote, setLifecycleErrorNote] = useState<string | null>(null);
  const [isUpdatingLifecycle, setIsUpdatingLifecycle] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editSecondaryGenres, setEditSecondaryGenres] = useState<string[]>([]);
  const [editReleaseType, setEditReleaseType] = useState("Single");
  const [editSongStory, setEditSongStory] = useState("");
  const [editCreativeNotes, setEditCreativeNotes] = useState("");
  const [showDistributionForm, setShowDistributionForm] = useState(false);
  const [distStatusInput, setDistStatusInput] = useState("not_submitted");
  const [mainLinkInput, setMainLinkInput] = useState("");
  const [preSaveLinkInput, setPreSaveLinkInput] = useState("");
  const [distStoryInput, setDistStoryInput] = useState("");
  const [distFormError, setDistFormError] = useState<string | null>(null);

  // Cover upload & Proof review states
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [showRevisionInput, setShowRevisionInput] = useState(false);
  const [revisionReason, setRevisionReason] = useState("");
  const [isReviewActionBusy, setIsReviewActionBusy] = useState(false);

  // Multi-track Audio & Private Playback states
  const [audioUploading, setAudioUploading] = useState(false);
  const [audioUploadProgress, setAudioUploadProgress] = useState(0);
  const [audioUploadStage, setAudioUploadStage] = useState<AudioUploadStage | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [failedTrackUpload, setFailedTrackUpload] = useState<{
    files: File[];
    targetTrackId?: string;
  } | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [audioStreamLoadingId, setAudioStreamLoadingId] = useState<string | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioUploadLockRef = useRef(false);
  const releaseAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioPlayRequestSeqRef = useRef(0);
  const [audioIntelOpen, setAudioIntelOpen] = useState(false);
  const [audioIntelLoading, setAudioIntelLoading] = useState(false);
  const [audioIntelData, setAudioIntelData] = useState<any>(null);

  const stopCardAudioPlayback = useCallback(() => {
    audioPlayRequestSeqRef.current += 1;
    if (releaseAudioRef.current) {
      try {
        releaseAudioRef.current.pause();
        releaseAudioRef.current.currentTime = 0;
        releaseAudioRef.current.removeAttribute("src");
        releaseAudioRef.current.load();
      } catch {
        // ignore audio reset error
      }
      releaseAudioRef.current = null;
    }
    setPlayingTrackId(null);
    setAudioStreamLoadingId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopCardAudioPlayback();
    };
  }, [stopCardAudioPlayback, activeWorkspace?.id]);

  // New Release Modal State (pre-filled from Artist DNA)
  const [isNewReleaseModalOpen, setIsNewReleaseModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newArtist, setNewArtist] = useState(dnaArtistName);
  const [newReleaseType, setNewReleaseType] = useState("Single");
  const [newReleaseDate, setNewReleaseDate] = useState("");
  const [newGenre, setNewGenre] = useState(dnaGenre);
  const [newSecondaryGenres, setNewSecondaryGenres] = useState<string[]>(dnaSecondaryGenres);
  const [newFeaturedArtists, setNewFeaturedArtists] = useState("");
  const [newLyrics, setNewLyrics] = useState("");
  const [newSongStory, setNewSongStory] = useState("");
  const [newCreativeNotes, setNewCreativeNotes] = useState("");
  const [newCoverMode, setNewCoverMode] = useState<"upload" | "request">("upload");
  const [newArtworkRequestBrief, setNewArtworkRequestBrief] = useState("");
  const [newCoverFile, setNewCoverFile] = useState<File | null>(null);
  const [newCoverPreviewUrl, setNewCoverPreviewUrl] = useState<string | null>(null);
  const [availableDroppedCovers, setAvailableDroppedCovers] = useState<
    Array<{
      id: string;
      name: string;
      url: string;
      dimensions: string;
      mimeType: string;
      size: number;
      createdAt: string;
      source: "artwork_studio" | "studio_delivery" | "cover_vault";
      artworkPurpose: string;
      attachedReleaseId?: string;
    }>
  >([]);
  const [loadingDroppedCovers, setLoadingDroppedCovers] = useState(false);
  const [showDetailDroppedCoverPicker, setShowDetailDroppedCoverPicker] = useState(false);
  const [attachingDroppedCoverId, setAttachingDroppedCoverId] = useState<string | null>(null);
  const [requestingDetailCover, setRequestingDetailCover] = useState(false);
  const [newAudioFiles, setNewAudioFiles] = useState<File[]>([]);
  const [newAudioPreviews, setNewAudioPreviews] = useState<Array<{ name: string; size: number; url: string }>>([]);
  const [newReleaseValidationError, setNewReleaseValidationError] = useState<string | null>(null);
  const [newReleaseFieldErrors, setNewReleaseFieldErrors] = useState<{
    title?: string;
    coverArtwork?: string;
    masterAudio?: string;
  }>({});
  const [newAutoSeedStarterWorkflow, setNewAutoSeedStarterWorkflow] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [createReleaseStage, setCreateReleaseStage] = useState<AudioUploadStage | null>(null);
  const createReleaseLockRef = useRef(false);

  const loadAvailableDroppedCovers = useCallback(
    async (releaseId?: string) => {
      if (!activeWorkspace?.id) return;
      setLoadingDroppedCovers(true);
      try {
        const res = await api.releases.listAvailableCovers(activeWorkspace.id, releaseId);
        setAvailableDroppedCovers(res.covers || []);
      } catch {
        setAvailableDroppedCovers([]);
      } finally {
        setLoadingDroppedCovers(false);
      }
    },
    [activeWorkspace?.id]
  );

  const loadAllReleases = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoadingList(true);
    try {
      const res = await api.releases.list(activeWorkspace.id, { includeArchived: true });
      setAllWorkspaceReleases(res.releases || []);
    } catch {
      setAllWorkspaceReleases([]);
    } finally {
      setLoadingList(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    void loadAllReleases();
  }, [loadAllReleases, contextReleases]);

  useEffect(() => {
    if (!newCoverFile) {
      setNewCoverPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(newCoverFile);
    setNewCoverPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [newCoverFile]);

  useEffect(() => {
    if (newAudioFiles.length === 0) {
      setNewAudioPreviews([]);
      return;
    }
    const previews = newAudioFiles.map((file) => ({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
    }));
    setNewAudioPreviews(previews);
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [newAudioFiles]);

  useEffect(() => {
    if (!isNewReleaseModalOpen) {
      setNewArtist(dnaArtistName);
      setNewGenre(dnaGenre);
      setNewSecondaryGenres(dnaSecondaryGenres);
      setNewReleaseValidationError(null);
      setNewReleaseFieldErrors({});
      setUploadProgress(null);
      return;
    }
    void loadAvailableDroppedCovers();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsNewReleaseModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isNewReleaseModalOpen, dnaArtistName, dnaGenre, dnaSecondaryGenres, loadAvailableDroppedCovers]);

  useEffect(() => {
    if (!showManageMenu) return;
    const handleOutside = (event: MouseEvent) => {
      if (manageMenuRef.current && !manageMenuRef.current.contains(event.target as Node)) {
        setShowManageMenu(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showManageMenu]);

  // Merge context updates with full workspace release list (including archived)
  const mergedReleases = useMemo(() => {
    const map = new Map<string, Release>();
    for (const rel of allWorkspaceReleases) map.set(rel.id, rel);
    for (const rel of contextReleases) map.set(rel.id, rel);
    return Array.from(map.values()).sort((a, b) =>
      String(b.updatedAt || b.releaseDate || "").localeCompare(String(a.updatedAt || a.releaseDate || ""))
    );
  }, [allWorkspaceReleases, contextReleases]);

  const filteredReleases = mergedReleases;

  const selectedRelease = useMemo(
    () => mergedReleases.find((r) => r.id === selectedReleaseId) || null,
    [mergedReleases, selectedReleaseId]
  );

  useEffect(() => {
    setAudioIntelOpen(false);
    setAudioIntelData(null);
  }, [selectedRelease?.id]);

  const handleToggleAudioIntelligence = async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    const nextOpen = !audioIntelOpen;
    setAudioIntelOpen(nextOpen);
    if (!nextOpen || audioIntelData) return;
    setAudioIntelLoading(true);
    try {
      const res = await api.phase3Intelligence.getReleaseAudioIntelligence(
        activeWorkspace.id,
        selectedRelease.id
      );
      setAudioIntelData(res);
    } catch (err: any) {
      onNotify(err?.message || "Could not run technical audio check.", "error");
    } finally {
      setAudioIntelLoading(false);
    }
  };

  // Sync deep-linked nav intent from Home / Promotion / Readiness
  useEffect(() => {
    if (!workspaceNavIntent) return;
    if (workspaceNavIntent.openCreateRelease) {
      setViewMode("list");
      setIsNewReleaseModalOpen(true);
      return;
    }
    if (workspaceNavIntent.releaseId) {
      setSelectedReleaseId(workspaceNavIntent.releaseId);
      setActiveReleaseId(workspaceNavIntent.releaseId);
      setViewMode("detail");
    }
  }, [workspaceNavIntent?.releaseId, workspaceNavIntent?.openCreateRelease, workspaceNavIntent?.ts, setActiveReleaseId]);

  const openReleaseDetail = (release: Release) => {
    setSelectedReleaseId(release.id);
    setActiveReleaseId(release.id);
    setShowDetailDroppedCoverPicker(false);
    setViewMode("detail");
  };

  const loadReleaseWorkspaceData = useCallback(async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id || viewMode !== "detail") {
      return;
    }
    const fetchSeq = ++activeFetchSeqRef.current;
    const planRes = await api.releases.getPlan(activeWorkspace.id, selectedRelease.id).catch(() => null);
    if (activeFetchSeqRef.current !== fetchSeq) return;
    setReleasePlan(planRes?.plan || null);
  }, [activeWorkspace?.id, selectedRelease?.id, selectedRelease?.updatedAt, viewMode]);

  useEffect(() => {
    void loadReleaseWorkspaceData();
    setShowRescheduleForm(false);
    setShowPostponeForm(false);
    setLifecycleModalMode(null);
    setLifecycleErrorNote(null);
    setShowEditForm(false);
    setShowRevisionInput(false);
    setAudioError(null);
    setCoverError(null);
    stopCardAudioPlayback();
    setAudioUploadProgress(0);
  }, [loadReleaseWorkspaceData, stopCardAudioPlayback]);

  const releaseTracks: ReleaseTrack[] = useMemo(() => {
    if (!selectedRelease) return [];
    if (Array.isArray(selectedRelease.tracks) && selectedRelease.tracks.length > 0) {
      return [...selectedRelease.tracks]
        .map((t) => ({ ...t, audioAssetId: t.audioAssetId || t.assetId || "" }))
        .sort((a, b) => (a.trackNumber || 0) - (b.trackNumber || 0));
    }
    const legacyId = selectedRelease.masterAudioAssetId || selectedRelease.audioAssetId;
    if (legacyId) {
      return [
        {
          id: `legacy_${legacyId}`,
          title: selectedRelease.masterAudioName?.replace(/\.[^/.]+$/, "") || selectedRelease.title,
          trackNumber: 1,
          audioAssetId: legacyId,
          fileName: selectedRelease.masterAudioName || "Master Track",
          format: selectedRelease.masterAudioFormat || "AUDIO",
          mimeType: selectedRelease.masterAudioMimeType || "audio/mpeg",
          sizeBytes: selectedRelease.masterAudioSizeBytes || 0,
          uploadedAt: selectedRelease.masterAudioUploadedAt || selectedRelease.updatedAt,
        },
      ];
    }
    return [];
  }, [selectedRelease]);

  const validateClientAudioFile = (file: File): string | null => {
    return validateAudioFileForUpload(file);
  };

  const formatAudioBytes = (bytes?: number) => {
    if (!bytes || bytes <= 0) return "—";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // --- Track Handlers ---
  const handleTrackFilesUpload = async (files: FileList | File[], targetTrackId?: string) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    if (audioUploadLockRef.current) return;
    const list = Array.from(files);
    if (list.length === 0) return;
    for (const file of list) {
      const err = validateClientAudioFile(file);
      if (err) {
        setAudioError(err);
        onNotify(err, "error");
        return;
      }
    }
    audioUploadLockRef.current = true;
    setAudioError(null);
    setFailedTrackUpload(null);
    setAudioUploading(true);
    setAudioUploadStage("validating");
    setAudioUploadProgress(2);
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        await api.releases.uploadTrack(activeWorkspace.id, selectedRelease.id, file, {
          ...(targetTrackId ? { trackId: targetTrackId } : {}),
          trackTitle: file.name.replace(/\.[^/.]+$/, ""),
          onStageChange: (stage) => setAudioUploadStage(stage),
          onProgress: (pct) => {
            setAudioUploadProgress(Math.round(((i + pct / 100) / list.length) * 100));
          },
        });
      }
      stopCardAudioPlayback();
      await Promise.all([refreshWorkspace(), loadReleaseWorkspaceData()]);
      onNotify(
        targetTrackId
          ? "Track audio replaced cleanly."
          : `${list.length} track${list.length > 1 ? "s" : ""} uploaded to "${selectedRelease.title}".`,
        "success"
      );
    } catch (err: any) {
      const msg = err?.message || "Failed to upload audio track";
      setAudioError(msg);
      setFailedTrackUpload({ files: list, targetTrackId });
      onNotify(msg, "error");
    } finally {
      audioUploadLockRef.current = false;
      setAudioUploading(false);
      setAudioUploadStage(null);
      if (audioFileInputRef.current) audioFileInputRef.current.value = "";
    }
  };

  const handleAttachDemoSampleAudio = async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id || !isDemo) return;
    setAudioError(null);
    setAudioUploading(true);
    setAudioUploadProgress(35);
    try {
      await api.releases.attachDemoSampleAudio(activeWorkspace.id, selectedRelease.id);
      setAudioUploadProgress(100);
      stopCardAudioPlayback();
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
      onNotify(`Sample MP3 master audio attached to "${selectedRelease.title}".`, "success");
    } catch (err: any) {
      const msg = err?.message || "Failed to load sample MP3";
      setAudioError(msg);
      onNotify(msg, "error");
    } finally {
      setAudioUploading(false);
      setAudioUploadProgress(0);
    }
  };

  const handleToggleAudioPlayback = async (targetKey: string, assetId: string) => {
    if (!activeWorkspace?.id || !assetId) return;
    if (playingTrackId === targetKey) {
      stopCardAudioPlayback();
      return;
    }

    stopCardAudioPlayback();
    const seq = ++audioPlayRequestSeqRef.current;
    setAudioStreamLoadingId(targetKey);
    setAudioError(null);
    try {
      const res = await api.releases.getMasterAudioStreamUrl(activeWorkspace.id, assetId);
      if (audioPlayRequestSeqRef.current !== seq) return;
      const audio = new Audio(res.streamUrl);
      releaseAudioRef.current = audio;
      audio.onended = () => {
        if (releaseAudioRef.current === audio) {
          stopCardAudioPlayback();
        }
      };
      audio.onerror = () => {
        if (releaseAudioRef.current === audio) {
          stopCardAudioPlayback();
          onNotify("Unable to play master audio preview.", "error");
        }
      };
      setPlayingTrackId(targetKey);
      await audio.play();
    } catch (err: any) {
      if (audioPlayRequestSeqRef.current === seq) {
        stopCardAudioPlayback();
        const msg = err?.message || "Could not authorize private audio playback";
        setAudioError(msg);
        onNotify(msg, "error");
      }
    } finally {
      if (audioPlayRequestSeqRef.current === seq) {
        setAudioStreamLoadingId(null);
      }
    }
  };

  // --- Cover Artwork Upload & Proof Review ---
  const handleCoverUpload = async (file: File) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setCoverError(null);
    setCoverUploading(true);
    try {
      const res = await api.releases.uploadCover(activeWorkspace.id, selectedRelease.id, file);
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
      onNotify(
        res.inspection?.warnings?.length
          ? `Cover uploaded (${res.inspection.width}×${res.inspection.height}px) with quality notes.`
          : `Cover uploaded (${res.inspection.width}×${res.inspection.height}px) and saved to release.`,
        "success"
      );
    } catch (err: any) {
      const msg = err?.message || "Cover upload failed";
      setCoverError(msg);
      onNotify(msg, "error");
    } finally {
      setCoverUploading(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  };

  const coverJob = releasePlan?.activeJobs?.find(
    (j) => j.id === releasePlan?.coverMilestone?.latestJobId
  );

  const handleApproveCover = async () => {
    if (!activeWorkspace?.id || !coverJob?.id) return;
    setIsReviewActionBusy(true);
    try {
      await api.productionJobs.approve(activeWorkspace.id, coverJob.id, {
        note: "Cover artwork approved for release.",
      });
      onNotify("Cover Artwork approved. Rollout deliverables unlocked.", "success");
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
    } catch (err: any) {
      onNotify(err?.message || "Failed to approve cover artwork", "error");
    } finally {
      setIsReviewActionBusy(false);
    }
  };

  const handleRequestCoverRevision = async () => {
    if (!activeWorkspace?.id || !coverJob?.id || !revisionReason.trim()) return;
    setIsReviewActionBusy(true);
    try {
      await api.productionJobs.requestRevision(activeWorkspace.id, coverJob.id, {
        reason: revisionReason.trim(),
        requestedChanges: revisionReason.trim(),
      });
      onNotify("Cover revision feedback submitted.", "success");
      setRevisionReason("");
      setShowRevisionInput(false);
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
    } catch (err: any) {
      onNotify(err?.message || "Failed to submit revision", "error");
    } finally {
      setIsReviewActionBusy(false);
    }
  };

  const handleAttachDroppedCoverInDetail = async (assetId: string) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setCoverError(null);
    setAttachingDroppedCoverId(assetId);
    try {
      await api.releases.attachCoverFromAsset(activeWorkspace.id, selectedRelease.id, assetId);
      setShowDetailDroppedCoverPicker(false);
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
      await loadAvailableDroppedCovers(selectedRelease.id);
      onNotify("Dropped cover artwork attached to your release. Rollout unlocked.", "success");
    } catch (err: any) {
      const msg = err?.message || "Failed to attach dropped cover artwork";
      setCoverError(msg);
      onNotify(msg, "error");
    } finally {
      setAttachingDroppedCoverId(null);
    }
  };

  const handleRequestCoverInDetail = async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setCoverError(null);
    setRequestingDetailCover(true);
    try {
      const briefLines = [
        `Cover Artwork request for "${selectedRelease.title}" (${selectedRelease.releaseType || "Single"}) by ${selectedRelease.artistName}`,
        selectedRelease.genre ? `Genre: ${selectedRelease.genre}` : null,
        selectedRelease.songStory ? `Song Story: ${selectedRelease.songStory}` : null,
        selectedRelease.creativeNotes ? `Creative Notes: ${selectedRelease.creativeNotes}` : null,
      ].filter(Boolean);

      await submitStudioRequest({
        title: `Cover Artwork: ${selectedRelease.title}`,
        serviceId: "cover_artwork",
        serviceName: "Cover Artwork",
        requestType: "cover_artwork",
        releaseId: selectedRelease.id,
        releaseAssetKey: "cover_artwork",
        assignedStudio: "artwork",
        deadline: selectedRelease.releaseDate,
        briefDetails:
          briefLines.join("\n") ||
          `Requesting 3000x3000px Master Cover Artwork for "${selectedRelease.title}".`,
        priority: "high",
        metadata: {
          releaseId: selectedRelease.id,
          releaseTitle: selectedRelease.title,
          releaseAssetKey: "cover_artwork",
          artworkPurpose: "cover_artwork",
        },
      } as any);
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
      onNotify(
        `Cover Artwork requested for "${selectedRelease.title}". Release is paused waiting for your cover drop.`,
        "success"
      );
    } catch (err: any) {
      const msg = err?.message || "Failed to request cover artwork";
      setCoverError(msg);
      onNotify(msg, "error");
    } finally {
      setRequestingDetailCover(false);
    }
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error(`Unable to read "${file.name}"`));
      };
      reader.onerror = () => reject(new Error(`Unable to read "${file.name}"`));
      reader.readAsDataURL(file);
    });

  // --- New Release Handler (Atomic: REQUIRES both Cover Artwork and Master Audio) ---
  const handleCreateRelease = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (createReleaseLockRef.current) return;
    setNewReleaseValidationError(null);
    const fieldErrs: { title?: string; coverArtwork?: string; masterAudio?: string } = {};

    if (!newTitle.trim()) {
      fieldErrs.title = "Release title is required.";
    }
    if (newCoverMode === "upload") {
      if (!newCoverFile) {
        fieldErrs.coverArtwork = "Upload a PNG, JPG, or WEBP cover artwork image, or switch to Request Artwork.";
      } else {
        const lower = newCoverFile.name.toLowerCase();
        if (lower.endsWith(".svg") || newCoverFile.type === "image/svg+xml") {
          fieldErrs.coverArtwork = "SVG images are not supported for cover artwork. Upload PNG, JPG, or WEBP.";
        }
      }
    }

    if (newAudioFiles.length === 0) {
      fieldErrs.masterAudio = "Attach at least one valid master audio file (.wav, .mp3, .flac, .m4a, .aac).";
    } else {
      for (const f of newAudioFiles) {
        const err = validateClientAudioFile(f);
        if (err) {
          fieldErrs.masterAudio = err;
          break;
        }
      }
    }

    if (Object.keys(fieldErrs).length > 0) {
      setNewReleaseFieldErrors(fieldErrs);
      const summary = [fieldErrs.title, fieldErrs.coverArtwork, fieldErrs.masterAudio].filter(Boolean).join(" ");
      setNewReleaseValidationError(summary);
      onNotify(summary, "error");
      return;
    }

    if (!activeWorkspace?.id) {
      setNewReleaseValidationError("Select an artist workspace before creating a release.");
      return;
    }

    createReleaseLockRef.current = true;
    setNewReleaseFieldErrors({});
    setIsSubmitting(true);
    setCreateReleaseStage("validating");
    setUploadProgress(2);
    try {
      const targetDate =
        newReleaseDate || new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
      const resolvedPrimaryGenre = newGenre.trim() || dnaGenre || "Afro-Fusion";

      const coverArtworkPayload =
        newCoverMode === "upload" && newCoverFile
          ? {
              mode: "upload" as const,
              fileName: newCoverFile.name,
              dataUrl: await readFileAsDataUrl(newCoverFile),
            }
          : {
              mode: "request" as const,
              brief: newArtworkRequestBrief.trim() || undefined,
            };

      const masterAudioTracks = newAudioFiles.map((f, index) => ({
        fileName: f.name,
        mimeType: f.type || "audio/mpeg",
        file: f,
        fileSizeBytes: f.size,
        trackTitle: f.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() || `Track ${index + 1}`,
        trackNumber: index + 1,
      }));

      const res = await api.releases.createWithAssets(
        activeWorkspace.id,
        {
          title: newTitle.trim(),
          artistName: newArtist.trim() || dnaArtistName || "Artist",
          releaseType: newReleaseType,
          releaseDate: targetDate,
          genre: resolvedPrimaryGenre,
          primaryGenre: resolvedPrimaryGenre,
          secondaryGenres: newSecondaryGenres,
          featuredArtists: newFeaturedArtists
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          songStory: newSongStory.trim(),
          creativeNotes: newCreativeNotes.trim(),
          autoSeedStarterWorkflow: newAutoSeedStarterWorkflow,
          coverArtwork: coverArtworkPayload,
          masterAudioTracks,
        },
        {
          onStageChange: (stage) => setCreateReleaseStage(stage),
          onProgress: (pct) => {
            setUploadProgress(Math.max(4, pct));
          },
        }
      );

      if (newCoverMode === "request" && res.release?.id) {
        const resolvedArtist = newArtist.trim() || dnaArtistName || "Artist";
        const briefLines = [
          `Cover Artwork request for "${res.release.title}" (${newReleaseType}) by ${resolvedArtist}`,
          resolvedPrimaryGenre ? `Genre: ${resolvedPrimaryGenre}` : null,
          newSongStory.trim() ? `Song Story: ${newSongStory.trim()}` : null,
          newCreativeNotes.trim() ? `Creative Notes: ${newCreativeNotes.trim()}` : null,
          newArtworkRequestBrief.trim() ? `Artwork Direction: ${newArtworkRequestBrief.trim()}` : null,
        ].filter(Boolean);

        let requestSubmitted = false;
        try {
          await submitStudioRequest({
            title: `Cover Artwork: ${res.release.title}`,
            serviceId: "cover_artwork",
            serviceName: "Cover Artwork",
            requestType: "cover_artwork",
            releaseId: res.release.id,
            releaseAssetKey: "cover_artwork",
            assignedStudio: "artwork",
            deadline: targetDate,
            briefDetails:
              briefLines.join("\n") ||
              `Requesting 3000x3000px Master Cover Artwork for "${res.release.title}".`,
            priority: "high",
            metadata: {
              releaseId: res.release.id,
              releaseTitle: res.release.title,
              releaseAssetKey: "cover_artwork",
              artworkPurpose: "cover_artwork",
            },
          } as any);
          requestSubmitted = true;
        } catch {
          requestSubmitted = false;
        }

        await Promise.all([refreshWorkspace(), loadAllReleases()]);
        if (requestSubmitted) {
          onNotify(
            `Draft release "${res.release.title}" created with ${masterAudioTracks.length} master track${masterAudioTracks.length > 1 ? "s" : ""} and a Cover Artwork request queued for the studio team.`,
            "success"
          );
        } else {
          onNotify(
            `Draft release "${res.release.title}" was saved with your master audio, but the artwork request could not be sent. Open the release to retry requesting cover artwork.`,
            "error"
          );
        }
      } else {
        await Promise.all([refreshWorkspace(), loadAllReleases()]);
        onNotify(
          `Release "${res.release.title}" created with cover artwork and ${masterAudioTracks.length} master track${masterAudioTracks.length > 1 ? "s" : ""}.`,
          "success"
        );
      }

      setIsNewReleaseModalOpen(false);
      setNewTitle("");
      setNewArtist(dnaArtistName);
      setNewGenre(dnaGenre);
      setNewSecondaryGenres(dnaSecondaryGenres);
      setNewFeaturedArtists("");
      setNewLyrics("");
      setNewSongStory("");
      setNewCreativeNotes("");
      setNewCoverMode("upload");
      setNewArtworkRequestBrief("");
      setNewCoverFile(null);
      setNewAudioFiles([]);
      setNewReleaseValidationError(null);
      setNewReleaseFieldErrors({});
      setNewAutoSeedStarterWorkflow(true);
      setUploadProgress(null);

      if (res.release?.id) {
        setSelectedReleaseId(res.release.id);
        setActiveReleaseId(res.release.id);
        setViewMode("detail");
      }
    } catch (err: any) {
      const msg = err?.message || "Failed to create release";
      if (err?.fieldErrors) {
        setNewReleaseFieldErrors(err.fieldErrors);
      }
      setNewReleaseValidationError(msg);
      onNotify(msg, "error");
    } finally {
      createReleaseLockRef.current = false;
      setIsSubmitting(false);
      setCreateReleaseStage(null);
      setUploadProgress(null);
    }
  };

  // --- Safe Lifecycle Handlers ---
  const handleSafeDeleteAttempt = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    setLifecycleErrorNote(null);
    try {
      await deleteRelease(selectedRelease.id);
      setLifecycleModalMode(null);
      setViewMode("list");
      setSelectedReleaseId(null);
      await loadAllReleases();
      onNotify(`Release "${selectedRelease.title}" removed cleanly.`, "info");
    } catch (err: any) {
      const msg = err?.message || "Could not remove release";
      if (msg.toLowerCase().includes("active") || msg.toLowerCase().includes("cancel")) {
        setLifecycleErrorNote(msg);
        setLifecycleModalMode("requires_cancellation");
      } else if (msg.toLowerCase().includes("financial") || msg.toLowerCase().includes("archive")) {
        setLifecycleErrorNote(msg);
        setLifecycleModalMode("archive_only");
      } else {
        onNotify(msg, "error");
      }
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleCancelAndClean = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    try {
      await cancelRelease(selectedRelease.id, true);
      setLifecycleModalMode(null);
      await loadAllReleases();
      await loadReleaseWorkspaceData();
      onNotify(`Release "${selectedRelease.title}" and active production requests cancelled.`, "info");
    } catch (err: any) {
      onNotify(err?.message || "Failed to cancel release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    try {
      await archiveRelease(selectedRelease.id);
      setLifecycleModalMode(null);
      await loadAllReleases();
      onNotify(
        `Release "${selectedRelease.title}" archived. Historical files and records remain preserved.`,
        "info"
      );
    } catch (err: any) {
      onNotify(err?.message || "Failed to archive release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease || !rescheduleDate) return;
    setIsUpdatingLifecycle(true);
    try {
      await rescheduleRelease(selectedRelease.id, rescheduleDate);
      setShowRescheduleForm(false);
      await loadAllReleases();
      await loadReleaseWorkspaceData();
      onNotify(`Release date updated to ${rescheduleDate}.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to reschedule release", "error");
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
      setShowPostponeForm(false);
      setPostponeReason("");
      await loadAllReleases();
      await loadReleaseWorkspaceData();
      onNotify(`Release "${selectedRelease.title}" marked as postponed.`, "info");
    } catch (err: any) {
      onNotify(err?.message || "Failed to postpone release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleResumeRelease = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    try {
      await updateRelease(selectedRelease.id, { status: "planning", postponedReason: "" } as any);
      await loadAllReleases();
      await loadReleaseWorkspaceData();
      onNotify(`Release "${selectedRelease.title}" resumed.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to resume release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease || !editTitle.trim()) return;
    setIsUpdatingLifecycle(true);
    try {
      const nextGenre = editGenre.trim() || selectedRelease.primaryGenre || selectedRelease.genre;
      await updateRelease(selectedRelease.id, {
        title: editTitle.trim(),
        genre: nextGenre,
        primaryGenre: nextGenre,
        secondaryGenres: editSecondaryGenres,
        subgenres: editSecondaryGenres,
        releaseType: editReleaseType,
        songStory: editSongStory.trim(),
        creativeNotes: editCreativeNotes.trim(),
      } as any);
      setShowEditForm(false);
      await loadAllReleases();
      await loadReleaseWorkspaceData();
      onNotify(`Release "${editTitle.trim()}" updated.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to update release details", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const openDistributionDrawer = () => {
    if (!selectedRelease) return;
    setDistStatusInput(normalizeDistributionStatus(selectedRelease.distributionStatus));
    setMainLinkInput(selectedRelease.smartLinkUrl || selectedRelease.streamingLink || "");
    setPreSaveLinkInput(selectedRelease.preSaveUrl || selectedRelease.preSaveLink || "");
    setDistStoryInput(
      selectedRelease.songStory || selectedRelease.narrative || (selectedRelease as any).description || ""
    );
    setDistFormError(null);
    setShowDistributionForm((v) => !v);
    setShowEditForm(false);
    setShowRescheduleForm(false);
    setShowPostponeForm(false);
  };

  const handleSaveDistributionLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease) return;
    const cleanMain = mainLinkInput.trim();
    const cleanPre = preSaveLinkInput.trim();
    const cleanStory = distStoryInput.trim();
    if (distStatusInput === "live" && !/^https?:\/\//i.test(cleanMain)) {
      setDistFormError("Add a valid https:// Main Release Link before marking this release Live.");
      return;
    }
    setDistFormError(null);
    setIsUpdatingLifecycle(true);
    try {
      await updateRelease(selectedRelease.id, {
        distributionStatus: distStatusInput,
        smartLinkUrl: cleanMain,
        streamingLink: cleanMain,
        preSaveUrl: cleanPre,
        preSaveLink: cleanPre,
        songStory: cleanStory,
        narrative: cleanStory,
      } as any);
      setShowDistributionForm(false);
      await loadAllReleases();
      await loadReleaseWorkspaceData();
      onNotify("Release story and streaming links saved.", "success");
    } catch (err: any) {
      const msg = err?.message || "Unable to save story and links";
      setDistFormError(msg);
      onNotify(msg, "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const isPlanSwitching = Boolean(selectedRelease && releasePlan?.releaseId !== selectedRelease.id);
  const activeReleasePlan = isPlanSwitching ? null : releasePlan;
  const activeCoverJob = activeReleasePlan?.activeJobs?.find(
    (j) => j.id === activeReleasePlan?.coverMilestone?.latestJobId
  );

  const canonicalCover = useMemo(
    () =>
      resolveCanonicalReleaseCover({
        release: selectedRelease,
        planCoverUrl: activeReleasePlan?.coverMilestone?.coverUrl,
        coverJob: activeCoverJob,
        assets,
      }),
    [selectedRelease, activeReleasePlan?.coverMilestone?.coverUrl, activeCoverJob, assets]
  );

  const activeCoverUrl = canonicalCover.canonicalUrl;
  const coverMilestoneStatus = activeReleasePlan?.coverMilestone?.status || "not_requested";

  const selectedFactualReadiness = selectedRelease
    ? computeFactualReleaseReadiness(selectedRelease, assets)
    : null;

  return (
    <div className="workspace-page space-y-5 sm:space-y-6 max-w-6xl mx-auto">
      {/* Hidden upload inputs */}
      <input
        ref={coverInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleCoverUpload(f);
        }}
      />
      <input
        ref={audioFileInputRef}
        type="file"
        multiple
        accept=".mp3,.wav,.flac,.m4a,.aac,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/aac"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleTrackFilesUpload(e.target.files);
        }}
      />

      {/* ===================================================================== */}
      {/* MODE 1: CANONICAL EDITORIAL RELEASE LISTING                            */}
      {/* ===================================================================== */}
      {viewMode === "list" || !selectedRelease ? (
        <div className="space-y-4 sm:space-y-5">
          <div className="rounded-2xl sm:rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
                  <span className="h-[2px] w-4 bg-[var(--accent-color)]" />
                  <span>Artist Release Catalog</span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
                  Releases
                </h2>
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
                  Your release workspaces—manage artwork, master audio, staged campaigns, promotional assets, and distribution links together.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsNewReleaseModalOpen(true)}
                className="bg-theme-accent inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer whitespace-nowrap min-h-[40px] self-start sm:self-auto"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>New Release</span>
              </button>
            </div>
          </div>

          {(isLoadingWorkspace || loadingList) && mergedReleases.length === 0 ? (
            <ReleasesListGridSkeleton count={6} />
          ) : filteredReleases.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-10 text-center space-y-3">
              <Disc3 className="w-9 h-9 text-[var(--accent-pill-text)] mx-auto opacity-80" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--bento-text)]">
                  {mergedReleases.length === 0
                    ? "No releases created yet"
                    : "No releases match this filter"}
                </p>
                <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                  Create your first single, EP, or album dossier to organize artwork, master audio, promotion, and distribution readiness.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewReleaseModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Release</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 items-stretch">
              {filteredReleases.map((release) => {
                const lifecycle = getLifecycleInfo(release);
                const cardCoverUrl = resolveCanonicalReleaseCover({ release, assets }).canonicalUrl;
                const factual = computeFactualReleaseReadiness(release, assets);
                const hasCover = Boolean(cardCoverUrl);
                const tracksCount = Array.isArray(release.tracks)
                  ? release.tracks.length
                  : release.masterAudioAssetId || release.audioAssetId
                  ? 1
                  : 0;
                const nextActionLabel = !hasCover
                  ? "Next: Attach cover art"
                  : tracksCount === 0
                  ? "Next: Upload master audio"
                  : factual.distribution.status === "Not Connected"
                  ? "Next: Connect streaming links"
                  : factual.campaign.status === "Not Started"
                  ? "Next: Review release rollout"
                  : `Campaign: ${factual.campaign.status}`;
                const statusColor =
                  lifecycle.label.toLowerCase().includes("released") ||
                  lifecycle.label.toLowerCase().includes("live") ||
                  lifecycle.label.toLowerCase().includes("ready")
                    ? "text-emerald-400"
                    : lifecycle.label.toLowerCase().includes("progress") ||
                      lifecycle.label.toLowerCase().includes("review")
                    ? "text-amber-400"
                    : "text-[var(--bento-muted)]";

                const tracksArr = Array.isArray(release.tracks) ? release.tracks : [];
                const primaryTrackAssetId =
                  tracksArr.find((t: any) => t?.audioAssetId || t?.assetId)?.audioAssetId ||
                  (tracksArr.find((t: any) => t?.assetId) as any)?.assetId ||
                  release.masterAudioAssetId ||
                  release.audioAssetId ||
                  "";
                const cardAudioKey = `card_${release.id}`;
                const isCardAudioPlaying = playingTrackId === cardAudioKey;
                const isCardAudioLoading = audioStreamLoadingId === cardAudioKey;

                return (
                  <article
                    key={release.id}
                    className="group h-full rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] transition-colors overflow-hidden flex flex-col justify-between min-w-0 p-3 sm:p-4 gap-2.5 sm:gap-3.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => openReleaseDetail(release)}
                        aria-label={`Open ${release.title}`}
                        className="w-full aspect-square sm:w-20 sm:h-20 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] overflow-hidden shrink-0 cursor-pointer"
                      >
                        <ProgressiveArtworkImage
                          src={cardCoverUrl}
                          alt={release.title}
                          fallback={
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-2 text-center text-[var(--bento-subtle)]">
                              <Disc3 className="w-6 h-6 opacity-75" />
                              <span className="font-mono text-[8px] uppercase tracking-wider">
                                No Cover
                              </span>
                            </div>
                          }
                        />
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                          <span className="font-bold text-[var(--accent-pill-text)] truncate">
                            {release.releaseType || "Single"}
                          </span>
                          <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
                          <span className={`inline-flex items-center gap-1.5 font-bold shrink-0 ${statusColor}`}>
                            {/review|awaiting|needs|postponed/i.test(lifecycle.label) && (
                              <AttentionBeacon tone="amber" size="xs" />
                            )}
                            {/progress/i.test(lifecycle.label) && (
                              <AttentionBeacon tone="sky" size="xs" />
                            )}
                            <span>{lifecycle.label}</span>
                          </span>
                        </div>

                        <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)] leading-tight truncate">
                          {release.title}
                        </h3>

                        <p className="font-mono text-[11px] text-[var(--bento-subtle)] flex items-center gap-1.5 tabular-nums truncate">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span>{release.releaseDate || "Date TBA"}</span>
                        </p>

                        <p className="text-[11px] text-[var(--bento-muted)] truncate">
                          {nextActionLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {primaryTrackAssetId && (
                        <button
                          type="button"
                          disabled={isCardAudioLoading}
                          onClick={() => void handleToggleAudioPlayback(cardAudioKey, primaryTrackAssetId)}
                          aria-label={isCardAudioPlaying ? `Stop audio for ${release.title}` : `Play audio for ${release.title}`}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                            isCardAudioPlaying
                              ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                              : "border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-card)] text-[var(--bento-text)]"
                          }`}
                        >
                          {isCardAudioPlaying ? (
                            <Square className="w-3 h-3 fill-current shrink-0" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                          )}
                          <span>
                            {isCardAudioLoading
                              ? "Loading..."
                              : isCardAudioPlaying
                              ? "Stop"
                              : "Play"}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openReleaseDetail(release)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 min-h-[40px] text-xs font-bold text-white cursor-pointer whitespace-nowrap hover:brightness-110 transition-all"
                      >
                        <span>Open Release</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ===================================================================== */
        /* MODE 2: CANONICAL SINGLE RELEASE DETAIL WORKSPACE                     */
        /* ===================================================================== */
        <div className="space-y-5">
          {/* Top Navigation & Primary / Grouped Secondary Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Releases</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {!selectedRelease.archived &&
                selectedRelease.status !== "cancelled" &&
                releaseTracks.length === 0 && (
                  <>
                    {isDemo && (
                      <button
                        type="button"
                        disabled={audioUploading}
                        onClick={() => void handleAttachDemoSampleAudio()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Music className="w-3.5 h-3.5" />
                        <span>{audioUploading ? "Loading MP3..." : "Use Sample MP3"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={audioUploading}
                      onClick={() => audioFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {audioUploading ? `Uploading (${audioUploadProgress}%)` : "Upload Audio"}
                      </span>
                    </button>
                  </>
                )}

              {!selectedRelease.archived &&
                selectedRelease.status !== "cancelled" &&
                !activeCoverUrl && (
                  <button
                    type="button"
                    disabled={coverUploading}
                    onClick={() => coverInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{coverUploading ? "Uploading..." : "Upload Cover"}</span>
                  </button>
                )}

              {(selectedRelease.status !== "cancelled" || !selectedRelease.archived) && (
                <div className="relative" ref={manageMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowManageMenu((v) => !v)}
                    aria-expanded={showManageMenu}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                    <span>Manage</span>
                  </button>

                  {showManageMenu && (
                    <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] shadow-xl p-1.5 z-30 space-y-0.5">
                      {selectedRelease.status !== "cancelled" && !selectedRelease.archived && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setShowManageMenu(false);
                              setEditTitle(selectedRelease.title || "");
                              setEditGenre(
                                selectedRelease.primaryGenre || selectedRelease.genre || ""
                              );
                              setEditSecondaryGenres(
                                Array.isArray(selectedRelease.secondaryGenres)
                                  ? selectedRelease.secondaryGenres
                                  : Array.isArray(selectedRelease.subgenres)
                                  ? selectedRelease.subgenres
                                  : []
                              );
                              setEditReleaseType(selectedRelease.releaseType || "Single");
                              setEditSongStory(selectedRelease.songStory || "");
                              setEditCreativeNotes(selectedRelease.creativeNotes || "");
                              setShowEditForm((v) => !v);
                              setShowRescheduleForm(false);
                              setShowPostponeForm(false);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer text-left"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                            <span>Edit Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setShowManageMenu(false);
                              setRescheduleDate(selectedRelease.releaseDate || "");
                              setShowRescheduleForm((v) => !v);
                              setShowEditForm(false);
                              setShowPostponeForm(false);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer text-left"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                            <span>Reschedule Date</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setShowManageMenu(false);
                              openDistributionDrawer();
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer text-left"
                          >
                            <Link2 className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                            <span>Streaming Links</span>
                          </button>

                          {releaseTracks.length > 0 && (
                            <button
                              type="button"
                              disabled={audioUploading}
                              onClick={() => {
                                setShowManageMenu(false);
                                audioFileInputRef.current?.click();
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer text-left disabled:opacity-50"
                            >
                              <Upload className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                              <span>{audioUploading ? `Uploading (${audioUploadProgress}%)` : "Add Audio Track"}</span>
                            </button>
                          )}

                          {selectedRelease.status === "postponed" ? (
                            <button
                              type="button"
                              onClick={() => {
                                setShowManageMenu(false);
                                void handleResumeRelease();
                              }}
                              disabled={isUpdatingLifecycle}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-400 hover:bg-[var(--bento-elevated)] cursor-pointer text-left"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Resume Release</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setShowManageMenu(false);
                                setShowPostponeForm((v) => !v);
                                setShowEditForm(false);
                                setShowRescheduleForm(false);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-amber-400 hover:bg-[var(--bento-elevated)] cursor-pointer text-left"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                              <span>Postpone</span>
                            </button>
                          )}
                        </>
                      )}

                      {!selectedRelease.archived && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowManageMenu(false);
                            setLifecycleErrorNote(null);
                            setLifecycleModalMode("remove");
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10 cursor-pointer text-left"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive / Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Release Dossier Header (Editorial Studio Press-Sheet Layout) */}
          <div className="bento-card p-0 overflow-hidden">
            {/* Top Studio Signal Rule */}
            <div
              aria-hidden="true"
              className="h-[2px] w-full"
              style={{
                background:
                  "linear-gradient(90deg, var(--accent-color) 0%, var(--accent-border) 55%, transparent 100%)",
              }}
            />

            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              {/* Top Side-by-Side Header: Crisp Framed Cover (Left) + Identity & Metadata (Right) */}
              <div className="grid grid-cols-[92px_minmax(0,1fr)] sm:grid-cols-[136px_minmax(0,1fr)] items-center sm:items-start gap-4 sm:gap-6">
                <div className="w-[92px] h-[92px] sm:w-[136px] sm:h-[136px] rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] overflow-hidden shrink-0 shadow-sm">
                  <ProgressiveArtworkImage
                    src={activeCoverUrl}
                    alt={selectedRelease.title}
                    fallback={
                      <div className="flex flex-col items-center justify-center p-2.5 text-center text-[var(--bento-muted)]">
                        <Disc3 className="w-6 h-6 sm:w-8 sm:h-8 mb-1 opacity-80" />
                        <span className="text-[8px] sm:text-[9px] font-mono uppercase tracking-wider">
                          Artwork Pending
                        </span>
                      </div>
                    }
                  />
                </div>

                <div className="min-w-0 space-y-2 sm:space-y-2.5">
                  {/* Editorial Typographic Metadata Row (Zero Pill Clutter) */}
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <span className="font-bold text-[var(--accent-pill-text)]">
                        {selectedRelease.releaseType || "Single"}
                      </span>
                      <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
                      <span className="text-[var(--bento-muted)] truncate">
                        {selectedRelease.genre || "Independent"}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-bold text-[var(--bento-text)] shrink-0">
                      {(() => {
                        const lbl = getLifecycleInfo(selectedRelease).label;
                        if (/review|awaiting|needs|postponed/i.test(lbl)) {
                          return <AttentionBeacon tone="amber" size="xs" />;
                        }
                        if (/progress/i.test(lbl)) {
                          return <AttentionBeacon tone="sky" size="xs" />;
                        }
                        if (/released|ready|live/i.test(lbl)) {
                          return <AttentionBeacon tone="emerald" size="xs" ping={false} />;
                        }
                        return null;
                      })()}
                      <span>{getLifecycleInfo(selectedRelease).label}</span>
                    </span>
                  </div>

                  <div className="space-y-0.5 sm:space-y-1">
                    <h1 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight leading-tight truncate sm:whitespace-normal [text-wrap:balance]">
                      {selectedRelease.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-[var(--bento-muted)] truncate">
                      By{" "}
                      <span className="text-[var(--bento-text)] font-medium">
                        {selectedRelease.artistName}
                      </span>
                      {Array.isArray(selectedRelease.featuredArtists) &&
                      selectedRelease.featuredArtists.length > 0
                        ? ` ft. ${selectedRelease.featuredArtists.join(", ")}`
                        : ""}
                    </p>
                  </div>

                  {/* Desktop Factual 3-Pillar Status Strip */}
                  {selectedFactualReadiness && (
                    <div className="hidden sm:grid grid-cols-3 gap-2 pt-1 max-w-xl">
                      {[selectedFactualReadiness.preparation, selectedFactualReadiness.distribution, selectedFactualReadiness.campaign].map((pillar) => (
                        <div
                          key={pillar.label}
                          className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/60 px-2.5 py-2"
                        >
                          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--bento-subtle)]">
                            {pillar.label}
                          </p>
                          <p className={`mt-0.5 text-xs font-bold truncate ${
                            pillar.tone === "success"
                              ? "text-emerald-400"
                              : pillar.tone === "warning"
                              ? "text-amber-400"
                              : pillar.tone === "danger"
                              ? "text-rose-400"
                              : pillar.tone === "info"
                              ? "text-sky-400"
                              : "text-[var(--bento-text)]"
                          }`}>
                            {pillar.status}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Factual 3-Pillar Status Strip */}
              {selectedFactualReadiness && (
                <div className="sm:hidden grid grid-cols-3 gap-1.5">
                  {[selectedFactualReadiness.preparation, selectedFactualReadiness.distribution, selectedFactualReadiness.campaign].map((pillar) => (
                    <div
                      key={pillar.label}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)]/60 px-2 py-1.5"
                    >
                      <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-[var(--bento-subtle)] truncate">
                        {pillar.label.replace("Release ", "")}
                      </p>
                      <p className={`mt-0.5 text-[11px] font-bold truncate ${
                        pillar.tone === "success"
                          ? "text-emerald-400"
                          : pillar.tone === "warning"
                          ? "text-amber-400"
                          : pillar.tone === "danger"
                          ? "text-rose-400"
                          : pillar.tone === "info"
                          ? "text-sky-400"
                          : "text-[var(--bento-text)]"
                      }`}>
                        {pillar.status}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* 4-Cell Editorial Spec Strip (Clean, Scannable Studio Data) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-xl border border-[var(--bento-border)] bg-[var(--bento-border)] overflow-hidden">
                <div className="bg-[var(--bento-bg)]/60 px-2.5 sm:px-3 py-2 sm:py-2.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                    Release Date
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--bento-text)] tabular-nums truncate">
                    {selectedRelease.releaseDate || "Date TBA"}
                    {activeReleasePlan?.daysUntilRelease !== null &&
                    activeReleasePlan?.daysUntilRelease !== undefined
                      ? ` (${
                          activeReleasePlan.daysUntilRelease >= 0
                            ? `T-${activeReleasePlan.daysUntilRelease}d`
                            : `T+${Math.abs(activeReleasePlan.daysUntilRelease)}d`
                        })`
                      : ""}
                  </p>
                </div>

                <div className="bg-[var(--bento-bg)]/60 px-2.5 sm:px-3 py-2 sm:py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                      Master Audio
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--bento-text)] tabular-nums truncate">
                      {releaseTracks.length} track{releaseTracks.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {releaseTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleToggleAudioIntelligence()}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-2 py-1.5 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                      >
                        {audioIntelOpen ? "Hide Check" : "Audio Check"}
                      </button>
                    )}
                    {releaseTracks[0]?.audioAssetId && (
                      <button
                        type="button"
                        disabled={audioStreamLoadingId === `detail_${selectedRelease.id}`}
                        onClick={() =>
                          void handleToggleAudioPlayback(
                            `detail_${selectedRelease.id}`,
                            releaseTracks[0].audioAssetId!
                          )
                        }
                        aria-label={
                          playingTrackId === `detail_${selectedRelease.id}`
                            ? `Stop ${selectedRelease.title} audio`
                            : `Play ${selectedRelease.title} audio`
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                          playingTrackId === `detail_${selectedRelease.id}`
                            ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                            : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                        }`}
                      >
                        {playingTrackId === `detail_${selectedRelease.id}` ? (
                          <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                        ) : (
                          <Play className="w-3 h-3 fill-current shrink-0" />
                        )}
                        <span>
                          {audioStreamLoadingId === `detail_${selectedRelease.id}`
                            ? "..."
                            : playingTrackId === `detail_${selectedRelease.id}`
                            ? "Stop"
                            : "Play"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-[var(--bento-bg)]/60 px-2.5 sm:px-3 py-2 sm:py-2.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                    Cover Art
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--bento-text)] truncate">
                    {activeCoverUrl
                      ? "Attached"
                      : coverMilestoneStatus === "awaiting_review"
                      ? "Proof Ready"
                      : coverMilestoneStatus !== "not_requested"
                      ? "In Studio"
                      : "Pending"}
                  </p>
                </div>

                <div className="bg-[var(--bento-bg)]/60 px-2.5 sm:px-3 py-2 sm:py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                      Release Links
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--bento-text)] truncate">
                      {selectedRelease.distributionStatus === "live"
                        ? "Marked Live"
                        : selectedRelease.distributionStatus === "submitted"
                          ? "Submitted (Self-Reported)"
                          : selectedRelease.distributionStatus === "pending_delivery"
                            ? "Pending Release Link"
                            : selectedRelease.preSaveUrl || selectedRelease.preSaveLink
                              ? "Pre-Save Saved"
                              : selectedRelease.smartLinkUrl ||
                                  selectedRelease.streamingLink ||
                                  Object.values(selectedRelease.dspLinks || {}).some(Boolean) ||
                                  Object.values(selectedRelease.smartLinks || {}).some(Boolean)
                                ? "Links Saved"
                                : "No Links Added"}
                    </p>
                  </div>
                  {!selectedRelease.archived && selectedRelease.status !== "cancelled" && (
                    <button
                      type="button"
                      onClick={openDistributionDrawer}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-2 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {showDistributionForm ? "Close" : "Update"}
                    </button>
                  )}
                </div>
              </div>

              {/* 4-Step Guided Launch Room Stepper */}
              {(() => {
                const prereqs = evaluateReleaseCampaignPrerequisites(selectedRelease, {
                  resolvedCoverUrl: activeCoverUrl || (hasReleaseCover(selectedRelease) ? "attached" : null),
                  trackCount:
                    releaseTracks.length > 0
                      ? releaseTracks.length
                      : hasReleaseCoreAudio(selectedRelease)
                      ? 1
                      : 0,
                });
                const kitPkg = selectedRelease.campaignPackage;
                const kitDelivered = prereqs.ready && Boolean(kitPkg?.delivered);
                const totalDeliverables =
                  prereqs.ready && Array.isArray(kitPkg?.deliverables)
                    ? kitPkg!.deliverables.length
                    : 0;
                const postedCount =
                  prereqs.ready && Array.isArray(kitPkg?.deliverables)
                    ? kitPkg!.deliverables.filter((d) => d.artistStatus === "posted").length
                    : 0;
                const postingDone =
                  prereqs.ready && totalDeliverables > 0 && postedCount >= totalDeliverables;

                const step2Meta = prereqs.step2Ready
                  ? "Complete"
                  : !prereqs.storyDone && !prereqs.linksDone
                  ? "Add Story & Links"
                  : !prereqs.storyDone
                  ? "Add Story"
                  : "Add Links";

                const steps = [
                  {
                    num: "01",
                    label: "Cover & Audio",
                    meta: prereqs.step1Ready
                      ? "Ready"
                      : !prereqs.coverDone && !prereqs.audioDone
                      ? "Needs Both"
                      : !prereqs.coverDone
                      ? "Needs Cover"
                      : "Needs Audio",
                    done: prereqs.step1Ready,
                    onClick: () => {
                      if (releaseTracks.length > 0 && !audioIntelOpen) {
                        void handleToggleAudioIntelligence();
                      }
                      document
                        .getElementById("release-cover-proof-anchor")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    },
                  },
                  {
                    num: "02",
                    label: "Story & Links",
                    meta: step2Meta,
                    done: prereqs.step2Ready,
                    onClick: () => {
                      if (!showDistributionForm) openDistributionDrawer();
                    },
                  },
                  {
                    num: "03",
                    label: "Campaign Kit",
                    meta: !prereqs.ready
                      ? "Complete 01 & 02"
                      : kitDelivered
                      ? `${totalDeliverables} Ready`
                      : kitPkg
                      ? "In Review"
                      : "Ready to Build",
                    done: kitDelivered,
                    onClick: () => {
                      document
                        .getElementById("release-launch-kit-anchor")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    },
                  },
                  {
                    num: "04",
                    label: "Post & Track",
                    meta: !prereqs.ready
                      ? "Waiting on Info"
                      : totalDeliverables > 0
                      ? `${postedCount}/${totalDeliverables} Posted`
                      : "Start Posting",
                    done: postingDone,
                    onClick: () => {
                      document
                        .getElementById("release-launch-kit-anchor")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    },
                  },
                ];

                const firstIncompleteIdx = steps.findIndex((s) => !s.done);
                return (
                  <nav
                    aria-label="Guided release launch steps"
                    className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1"
                  >
                    {steps.map((step, idx) => {
                      const isCurrent = idx === firstIncompleteIdx;
                      return (
                        <button
                          key={step.num}
                          type="button"
                          onClick={step.onClick}
                          className={`min-h-[54px] rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            step.done
                              ? "border-emerald-500/35 bg-emerald-500/[0.06] text-[var(--bento-text)]"
                              : isCurrent
                              ? "border-amber-500/50 bg-amber-500/[0.08] text-[var(--bento-text)]"
                              : "border-[var(--bento-border)] bg-[var(--bento-bg)]/50 text-[var(--bento-muted)] hover:border-[var(--bento-text)]/30"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[var(--bento-subtle)] tabular-nums">
                              {step.num} · {step.label}
                            </p>
                            <p
                              className={`mt-0.5 text-xs font-bold truncate tabular-nums ${
                                step.done
                                  ? "text-emerald-400"
                                  : isCurrent
                                  ? "text-amber-300"
                                  : "text-[var(--bento-muted)]"
                              }`}
                            >
                              {step.meta}
                            </p>
                          </div>
                          {step.done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : isCurrent ? (
                            <AttentionBeacon tone="amber" size="sm" />
                          ) : (
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[var(--bento-subtle)]" />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                );
              })()}

              {audioIntelOpen && (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-pill-text)]">
                      Audio Technical &amp; DSP Compliance Check
                    </span>
                    <span className="text-[10px] text-[var(--bento-subtle)]">
                      Signal inspection only (not subjective mastering critique)
                    </span>
                  </div>
                  {audioIntelLoading ? (
                    <p className="text-[11px] text-[var(--bento-muted)]">Inspecting master audio signal &amp; headers...</p>
                  ) : audioIntelData?.tracks?.length ? (
                    <div className="space-y-2">
                      {audioIntelData.tracks.map((tr: any) => (
                        <div
                          key={tr.trackId}
                          className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--bento-text)]">
                              #{tr.trackNumber} {tr.title} ({tr.report?.formatSummary?.detectedFormat?.toUpperCase() || "AUDIO"})
                            </span>
                            <span
                              className={`font-mono text-[10px] uppercase font-bold ${
                                tr.report?.dspTechnicalCompliance?.verdict === "distribution_ready"
                                  ? "text-emerald-400"
                                  : "text-amber-400"
                              }`}
                            >
                              {String(tr.report?.dspTechnicalCompliance?.verdict || "checked").replace(/_/g, " ")}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-3 font-mono text-[10px] text-[var(--bento-muted)] tabular-nums">
                            {tr.report?.formatSummary?.sampleRateHz && (
                              <span>{tr.report.formatSummary.sampleRateHz} Hz</span>
                            )}
                            {tr.report?.formatSummary?.bitDepth && (
                              <span>{tr.report.formatSummary.bitDepth}-bit</span>
                            )}
                            {typeof tr.report?.signalMetrics?.samplePeakDbfs === "number" && (
                              <span>Peak {tr.report.signalMetrics.samplePeakDbfs} dBFS</span>
                            )}
                            {typeof tr.report?.signalMetrics?.integratedLufs === "number" && (
                              <span>{tr.report.signalMetrics.integratedLufs} LUFS</span>
                            )}
                            <span>Clipping: {tr.report?.signalMetrics?.clippingRisk || "none"}</span>
                          </div>
                          {Array.isArray(tr.report?.recommendations) &&
                            tr.report.recommendations.filter((r: any) => r.severity !== "pass").length > 0 && (
                              <div className="text-[11px] text-amber-200/90">
                                {tr.report.recommendations
                                  .filter((r: any) => r.severity !== "pass")
                                  .slice(0, 2)
                                  .map((r: any) => `${r.title}: ${r.action}`)
                                  .join(" · ")}
                              </div>
                            )}
                        </div>
                      ))}
                      {audioIntelData.distinctionNotice && (
                        <p className="text-[10px] text-[var(--bento-subtle)]">
                          {audioIntelData.distinctionNotice}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--bento-muted)]">No uploaded audio track metadata found to inspect.</p>
                  )}
                </div>
              )}

              {/* Missing Launch Assets Strip */}
              {(!activeCoverUrl || releaseTracks.length === 0) &&
                !selectedRelease.archived &&
                selectedRelease.status !== "cancelled" && (
                  <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <span className="text-amber-200 font-medium flex items-center gap-2 min-w-0">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                        <span className="leading-snug">
                          {!activeCoverUrl &&
                          (coverMilestoneStatus === "requested" ||
                            coverMilestoneStatus === "in_production" ||
                            coverMilestoneStatus === "awaiting_review" ||
                            coverMilestoneStatus === "revision_requested")
                            ? coverMilestoneStatus === "awaiting_review"
                              ? "Cover Artwork proof ready for approval below."
                              : "Paused — Waiting for Studio Cover Artwork drop."
                            : `Missing launch assets: ${[
                                !activeCoverUrl ? "Cover Artwork" : null,
                                releaseTracks.length === 0 ? "Master Audio" : null,
                              ]
                                .filter(Boolean)
                                .join(" & ")}`}
                        </span>
                      </span>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!activeCoverUrl && (
                          <>
                            <button
                              type="button"
                              disabled={coverUploading}
                              onClick={() => coverInputRef.current?.click()}
                              className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black cursor-pointer disabled:opacity-50"
                            >
                              {coverUploading ? "Uploading Cover..." : "Upload Cover"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = !showDetailDroppedCoverPicker;
                                setShowDetailDroppedCoverPicker(next);
                                if (next) void loadAvailableDroppedCovers(selectedRelease.id);
                              }}
                              className="rounded-lg border border-amber-400/40 bg-black/25 px-3 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer"
                            >
                              Use Dropped Cover
                            </button>
                            {coverMilestoneStatus === "not_requested" && (
                              <button
                                type="button"
                                disabled={requestingDetailCover}
                                onClick={() => void handleRequestCoverInDetail()}
                                className="rounded-lg border border-amber-400/40 bg-black/25 px-3 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer disabled:opacity-50"
                              >
                                {requestingDetailCover ? "Requesting..." : "Request Cover Art"}
                              </button>
                            )}
                          </>
                        )}
                        {releaseTracks.length === 0 && (
                          <>
                            {isDemo && (
                              <button
                                type="button"
                                disabled={audioUploading}
                                onClick={() => void handleAttachDemoSampleAudio()}
                                className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black cursor-pointer disabled:opacity-50"
                              >
                                {audioUploading ? "Loading MP3..." : "Use Sample MP3"}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={audioUploading}
                              onClick={() => audioFileInputRef.current?.click()}
                              className="rounded-lg border border-amber-400/40 bg-black/25 px-3 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer disabled:opacity-50"
                            >
                              {audioUploading ? `Uploading (${audioUploadProgress}%)` : "Upload Audio"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {showDetailDroppedCoverPicker && !activeCoverUrl && (
                      <div className="pt-2 border-t border-amber-500/25 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-amber-100">
                            Available Dropped Music Cover Art
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowDetailDroppedCoverPicker(false)}
                            className="text-[11px] text-amber-200/80 hover:text-amber-100 cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                        {loadingDroppedCovers ? (
                          <p className="text-[11px] text-amber-200/80">Checking Cover Vault...</p>
                        ) : availableDroppedCovers.length === 0 ? (
                          <p className="text-[11px] text-amber-200/80">
                            No unassigned dropped music cover art is in your Cover Vault yet. Cover artwork crafted in Artwork Studio will appear here once dropped.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {availableDroppedCovers.map((cov) => (
                              <button
                                key={cov.id}
                                type="button"
                                disabled={attachingDroppedCoverId === cov.id}
                                onClick={() => void handleAttachDroppedCoverInDetail(cov.id)}
                                className="text-left rounded-xl border border-amber-400/30 bg-black/30 hover:border-amber-300 p-1.5 space-y-1 cursor-pointer disabled:opacity-50"
                              >
                                <div className="aspect-square rounded-lg overflow-hidden bg-[#1D1D24]">
                                  <img
                                    src={cov.url}
                                    alt={cov.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <p className="text-[10px] font-bold text-white truncate">
                                  {attachingDroppedCoverId === cov.id ? "Applying..." : cov.name}
                                </p>
                                <p className="text-[9px] font-mono text-amber-200/80">
                                  {cov.dimensions}
                                </p>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              {coverError && <p className="text-xs text-rose-400">{coverError}</p>}
              {audioUploading && (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
                    <span>{formatAudioUploadStageLabel(audioUploadStage)}</span>
                    <span className="tabular-nums">{audioUploadProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                    <div
                      className="h-full bg-[#FF1E1E] transition-all duration-150"
                      style={{ width: `${audioUploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
              {audioError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/45 bg-rose-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-200"
                >
                  <span>{audioError}</span>
                  {failedTrackUpload && !audioUploading && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleTrackFilesUpload(
                          failedTrackUpload.files,
                          failedTrackUpload.targetTrackId
                        )
                      }
                      className="rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 px-2.5 py-1 text-[11px] font-bold text-rose-100 cursor-pointer"
                    >
                      Retry Upload
                    </button>
                  )}
                </div>
              )}

            {/* Inline Edit / Reschedule / Postpone / Archive Drawers */}
            {showEditForm && (
              <form
                onSubmit={handleEditSubmit}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Release title"
                    className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                  <select
                    value={editReleaseType}
                    onChange={(e) => setEditReleaseType(e.target.value)}
                    className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  >
                    <option value="Single">Single</option>
                    <option value="EP">EP</option>
                    <option value="Album">Album</option>
                    <option value="Mixtape">Mixtape</option>
                    <option value="Remix">Remix</option>
                    <option value="Deluxe">Deluxe</option>
                  </select>
                </div>
                <GenreSelector
                  primaryGenre={editGenre}
                  onPrimaryGenreChange={setEditGenre}
                  secondaryGenres={editSecondaryGenres}
                  onSecondaryGenresChange={setEditSecondaryGenres}
                  primaryLabel="Primary Genre"
                  secondaryLabel="Secondary Genres"
                  compact
                />
                <textarea
                  rows={2}
                  value={editSongStory}
                  onChange={(e) => setEditSongStory(e.target.value)}
                  placeholder="Release story and background"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <div className="flex justify-end gap-2">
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
                    className="bg-theme-accent rounded-lg px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    {isUpdatingLifecycle ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            )}

            {showRescheduleForm && (
              <form onSubmit={handleRescheduleSubmit} className="flex flex-wrap items-center gap-2">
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
                  className="bg-theme-accent rounded-lg px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Apply New Date
                </button>
              </form>
            )}

            {showDistributionForm && (
              <form
                onSubmit={handleSaveDistributionLinks}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent-pill-text)] font-bold">
                      02 · Release Story &amp; Streaming Links
                    </p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Complete your song narrative and pre-save/streaming link so campaign graphics, captions, and links build accurately.
                    </p>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                    Release Story / Narrative *
                  </span>
                  <textarea
                    rows={2}
                    value={distStoryInput}
                    onChange={(e) => setDistStoryInput(e.target.value)}
                    placeholder="What inspired this song, its mood, and what fans should feel when they press play..."
                    className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                      Release Status (Manual)
                    </span>
                    <select
                      value={distStatusInput}
                      onChange={(e) => setDistStatusInput(e.target.value)}
                      className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    >
                      {DISTRIBUTION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                      Main Release Link *
                    </span>
                    <input
                      type="url"
                      value={mainLinkInput}
                      onChange={(e) => setMainLinkInput(e.target.value)}
                      placeholder="https://open.spotify.com/album/..."
                      className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                      Pre-Save Link (Or Smart Link)
                    </span>
                    <input
                      type="url"
                      value={preSaveLinkInput}
                      onChange={(e) => setPreSaveLinkInput(e.target.value)}
                      placeholder="https://your-presave-link.com/..."
                      className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                  </label>
                </div>

                {distFormError && <p className="text-xs text-rose-400">{distFormError}</p>}

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDistributionForm(false)}
                    className="rounded-lg bg-[var(--bento-elevated)] px-3 py-1.5 text-xs text-[var(--bento-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdatingLifecycle}
                    className="bg-theme-accent rounded-lg px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {isUpdatingLifecycle ? "Saving..." : "Save Story & Links"}
                  </button>
                </div>
              </form>
            )}

            {showPostponeForm && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={postponeReason}
                  onChange={(e) => setPostponeReason(e.target.value)}
                  placeholder="Reason for postponing (optional)"
                  className="flex-1 min-w-[200px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                />
                <button
                  type="button"
                  onClick={handlePostponeConfirm}
                  disabled={isUpdatingLifecycle}
                  className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Confirm Postpone
                </button>
              </div>
            )}

            {lifecycleModalMode && (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
                <p className="text-xs font-bold text-rose-200">
                  {lifecycleModalMode === "requires_cancellation"
                    ? "Active Production Exists"
                    : lifecycleModalMode === "archive_only"
                    ? "Archive Release Safely"
                    : `Remove or Archive "${selectedRelease.title}"`}
                </p>
                <p className="text-xs text-rose-200/90">
                  {lifecycleErrorNote ||
                    "Draft releases without studio activity can be deleted directly. Active or released records can be archived to preserve files and history."}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLifecycleModalMode(null)}
                    className="rounded-lg bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                  >
                    Keep Release
                  </button>
                  {lifecycleModalMode === "requires_cancellation" && (
                    <button
                      type="button"
                      disabled={isUpdatingLifecycle}
                      onClick={handleCancelAndClean}
                      className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancel Release &amp; Active Requests
                    </button>
                  )}
                  {lifecycleModalMode === "remove" && (
                    <button
                      type="button"
                      disabled={isUpdatingLifecycle}
                      onClick={handleSafeDeleteAttempt}
                      className="rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      {isUpdatingLifecycle ? "Processing..." : "Delete Draft"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isUpdatingLifecycle}
                    onClick={handleArchiveConfirm}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                  >
                    Archive Release
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* FOCUSED RELEASE CREATIVE & ROLLOUT VIEW                           */}
          {/* ================================================================= */}
          <div id="release-launch-kit-anchor" className="space-y-5 scroll-mt-20">
            {activeWorkspace?.id && (
              <ReleaseCampaignKitPanel
                key={selectedRelease.id}
                workspaceId={activeWorkspace.id}
                release={selectedRelease}
                resolvedCoverUrl={activeCoverUrl || (hasReleaseCover(selectedRelease) ? "attached" : null)}
                trackCount={
                  releaseTracks.length > 0
                    ? releaseTracks.length
                    : hasReleaseCoreAudio(selectedRelease)
                    ? 1
                    : 0
                }
                onRequestFixAssets={() => {
                  document
                    .getElementById("release-cover-proof-anchor")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                onRequestEditStoryAndLinks={() => {
                  if (!showDistributionForm) openDistributionDrawer();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onNotify={onNotify}
                onUpdated={async () => {
                  await refreshWorkspace();
                  await loadReleaseWorkspaceData();
                }}
              />
            )}

            {/* Cover Proof Review or Revision Proof History (shown strictly when proofs exist) */}
            <div id="release-cover-proof-anchor" className="scroll-mt-20" />
            {coverJob &&
              (coverMilestoneStatus === "awaiting_review" ||
                coverMilestoneStatus === "revision_requested" ||
                canonicalCover.revisionProofs.length > 0) && (
                <div className="bento-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-bold inline-flex items-center gap-1.5">
                        {coverMilestoneStatus === "awaiting_review" && (
                          <AttentionBeacon tone="amber" size="xs" />
                        )}
                        <span>Proof Review &amp; Archive</span>
                      </p>
                      <h3 className="text-sm font-bold text-[var(--bento-text)]">
                        {coverMilestoneStatus === "awaiting_review"
                          ? "Artwork Proof Ready for Review"
                          : `Revision Proof History (${canonicalCover.revisionProofs.length})`}
                      </h3>
                    </div>

                    {coverMilestoneStatus === "awaiting_review" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowRevisionInput((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Request Revision</span>
                        </button>
                        <button
                          type="button"
                          disabled={isReviewActionBusy}
                          onClick={handleApproveCover}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{isReviewActionBusy ? "Approving..." : "Approve Artwork"}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {canonicalCover.revisionProofs.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {canonicalCover.revisionProofs.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2 space-y-1.5"
                        >
                          <div className="aspect-square rounded-lg overflow-hidden bg-[#23232A]">
                            <ProgressiveArtworkImage src={v.previewUrl} alt={v.title} />
                          </div>
                          <p className="text-[11px] font-bold text-[var(--bento-text)] truncate">
                            {v.title}
                          </p>
                          <p className="text-[10px] font-mono text-[var(--bento-muted)]">
                            v{v.versionNumber} · {v.status || "archived"}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {showRevisionInput && coverMilestoneStatus === "awaiting_review" && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--bento-border)]">
                      <input
                        type="text"
                        value={revisionReason}
                        onChange={(e) => setRevisionReason(e.target.value)}
                        placeholder="Describe revision notes for the designer..."
                        className="flex-1 min-w-[200px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                      <button
                        type="button"
                        onClick={handleRequestCoverRevision}
                        disabled={isReviewActionBusy || !revisionReason.trim()}
                        className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        Submit Revision
                      </button>
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      )}

      {/* New Release Modal (Atomic: Both Cover Artwork & Master Audio Required) */}
      {isNewReleaseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register New Release"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <form
            noValidate
            onSubmit={handleCreateRelease}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent-pill-text)] font-bold">
                  New Release Dossier
                </p>
                <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  Create Release
                </h2>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Attach both official cover artwork and master audio to launch your release workspace.
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsNewReleaseModalOpen(false)}
                aria-label="Close Create Release dialog"
                className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Release Title *
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    setNewReleaseFieldErrors((p) => ({ ...p, title: undefined }));
                    setNewReleaseValidationError(null);
                  }}
                  placeholder="e.g. Midnight Signal"
                  className={`w-full rounded-xl bg-[var(--bento-input)] border px-3 py-2 text-xs text-[var(--bento-text)] ${
                    newReleaseFieldErrors.title ? "border-rose-500" : "border-[var(--bento-border)]"
                  }`}
                />
                {newReleaseFieldErrors.title && (
                  <p className="mt-1 text-[10px] text-rose-400">{newReleaseFieldErrors.title}</p>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Primary Artist Name
                </label>
                <input
                  type="text"
                  value={newArtist}
                  onChange={(e) => setNewArtist(e.target.value)}
                  placeholder={dnaArtistName || "Artist Name"}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                {(artistDNA?.stageName || artistDNA?.artistName) && (
                  <p className="mt-1 text-[10px] text-[var(--bento-subtle)]">
                    Pre-filled from Artist DNA
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Release Format
                </label>
                <select
                  value={newReleaseType}
                  onChange={(e) => setNewReleaseType(e.target.value)}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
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
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Target Release Date
                </label>
                <input
                  type="date"
                  value={newReleaseDate}
                  onChange={(e) => setNewReleaseDate(e.target.value)}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Featured Artists (Comma-separated)
                </label>
                <input
                  type="text"
                  value={newFeaturedArtists}
                  onChange={(e) => setNewFeaturedArtists(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5">
              <GenreSelector
                primaryGenre={newGenre}
                onPrimaryGenreChange={setNewGenre}
                secondaryGenres={newSecondaryGenres}
                onSecondaryGenresChange={setNewSecondaryGenres}
                primaryLabel="Primary Genre"
                secondaryLabel="Secondary Genres"
                compact
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Song Story &amp; Direction Notes
              </label>
              <textarea
                rows={2}
                value={newSongStory}
                onChange={(e) => setNewSongStory(e.target.value)}
                placeholder="Share what this release means and the visual mood you envision..."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-3 text-xs text-[var(--bento-text)]"
              />
            </div>

            <div className="space-y-3 pt-1">
              {/* MANDATORY COVER ARTWORK */}
              <div
                className={`rounded-2xl border bg-[var(--bento-bg)] p-3.5 space-y-3 ${
                  newReleaseFieldErrors.coverArtwork
                    ? "border-rose-500/70"
                    : "border-[var(--bento-border)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[var(--bento-text)]">
                    Cover Artwork *
                  </label>
                  <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-0.5">
                    {(
                      [
                        { id: "upload", label: "Upload Cover" },
                        { id: "request", label: "Request Artwork" },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setNewCoverMode(mode.id);
                          setNewReleaseFieldErrors((p) => ({ ...p, coverArtwork: undefined }));
                          setNewReleaseValidationError(null);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          newCoverMode === mode.id
                            ? "bg-theme-accent text-white"
                            : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {newCoverMode === "upload" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--bento-subtle)]">
                      <span>Upload your finished square cover art</span>
                      <span className="font-mono">PNG / JPG / WEBP</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {newCoverPreviewUrl && (
                        <img
                          src={newCoverPreviewUrl}
                          alt="Cover preview"
                          className="w-14 h-14 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <input
                          type="file"
                          aria-label="Cover artwork image file"
                          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            if (f && (f.name.toLowerCase().endsWith(".svg") || f.type === "image/svg+xml")) {
                              setNewCoverFile(null);
                              setNewReleaseFieldErrors((p) => ({
                                ...p,
                                coverArtwork: "SVG files cannot be used as release cover artwork. Select a PNG, JPG, or WEBP image.",
                              }));
                              return;
                            }
                            setNewCoverFile(f);
                            setNewReleaseFieldErrors((p) => ({ ...p, coverArtwork: undefined }));
                            setNewReleaseValidationError(null);
                          }}
                          className="block w-full text-[11px] text-[var(--bento-muted)]"
                        />
                        {newCoverFile && (
                          <p className="text-[10px] font-mono text-emerald-400 truncate">
                            {newCoverFile.name} · {formatAudioBytes(newCoverFile.size)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {newCoverMode === "request" && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Ask KeedoHub&apos;s studio team to design your 3000×3000px Master Cover Artwork. Your release will save as a draft with your master audio attached until your artwork is delivered.
                    </p>
                    <div className="space-y-1">
                      <label
                        htmlFor="new-release-artwork-brief"
                        className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase tracking-wider"
                      >
                        Visual Direction / Notes (Optional)
                      </label>
                      <textarea
                        id="new-release-artwork-brief"
                        rows={3}
                        maxLength={1000}
                        value={newArtworkRequestBrief}
                        onChange={(e) => setNewArtworkRequestBrief(e.target.value)}
                        placeholder="Describe mood, colors, references, photography style, or text you want on the cover..."
                        className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)] resize-y"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--bento-subtle)]">
                      <span>Already have finished cover art?</span>
                      <button
                        type="button"
                        onClick={() => setNewCoverMode("upload")}
                        className="font-bold text-[var(--bento-text)] hover:underline cursor-pointer"
                      >
                        Switch to Upload Cover
                      </button>
                    </div>
                  </div>
                )}

                {newReleaseFieldErrors.coverArtwork && (
                  <p className="text-[11px] text-rose-400 font-medium">
                    {newReleaseFieldErrors.coverArtwork}
                  </p>
                )}
              </div>

              {/* MANDATORY MASTER AUDIO */}
              <div
                className={`rounded-2xl border bg-[var(--bento-bg)] p-3.5 space-y-2.5 ${
                  newReleaseFieldErrors.masterAudio
                    ? "border-rose-500/70"
                    : "border-[var(--bento-border)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[var(--bento-text)]">
                    Master Audio Track(s) *
                  </label>
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                    WAV / MP3 / FLAC / M4A / AAC
                  </span>
                </div>
                <input
                  type="file"
                  aria-label="Master audio track files"
                  multiple
                  accept=".mp3,.wav,.flac,.m4a,.aac,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/aac"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    setNewAudioFiles(files);
                    setNewReleaseFieldErrors((p) => ({ ...p, masterAudio: undefined }));
                    setNewReleaseValidationError(null);
                  }}
                  className="block w-full text-[11px] text-[var(--bento-muted)]"
                />
                {newAudioPreviews.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {newAudioPreviews.map((track, idx) => (
                      <div
                        key={`${track.name}-${idx}`}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileAudio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="font-semibold text-[var(--bento-text)] truncate">
                              {track.name}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--bento-subtle)] shrink-0">
                              {formatAudioBytes(track.size)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setNewAudioFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove ${track.name}`}
                            className="p-1 text-[var(--bento-muted)] hover:text-rose-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <audio controls preload="metadata" src={track.url} className="w-full h-8" />
                      </div>
                    ))}
                  </div>
                )}
                {newReleaseFieldErrors.masterAudio && (
                  <p className="text-[11px] text-rose-400 font-medium">
                    {newReleaseFieldErrors.masterAudio}
                  </p>
                )}
              </div>
            </div>

            {newReleaseValidationError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/45 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {newReleaseValidationError}
              </div>
            )}

            {uploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--bento-muted)]">
                  <span>{formatAudioUploadStageLabel(createReleaseStage)}</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-[#FF1E1E] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={newAutoSeedStarterWorkflow}
                onChange={(e) => setNewAutoSeedStarterWorkflow(e.target.checked)}
              />
              <span>Create date-anchored starter rollout tasks automatically</span>
            </label>

            {(() => {
              const hasCoverReady =
                newCoverMode === "upload"
                  ? Boolean(
                      newCoverFile &&
                        !newCoverFile.name.toLowerCase().endsWith(".svg") &&
                        newCoverFile.type !== "image/svg+xml"
                    )
                  : true;
              const hasAudioReady = newAudioFiles.length > 0;
              const canSubmitRelease = hasCoverReady && hasAudioReady && !isSubmitting;

              return (
                <>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        hasCoverReady ? "text-emerald-400" : "text-amber-400"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {newCoverMode === "request"
                          ? "Artwork Request Queued on Create"
                          : hasCoverReady
                          ? "Cover Artwork Ready"
                          : "Cover Artwork Required"}
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        hasAudioReady ? "text-emerald-400" : "text-amber-400"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{hasAudioReady ? `Master Audio Ready (${newAudioFiles.length})` : "Master Audio Required"}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--bento-border)]">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setIsNewReleaseModalOpen(false)}
                      className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer disabled:opacity-40"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!canSubmitRelease}
                      title={
                        !hasCoverReady && !hasAudioReady
                          ? "Upload Cover Artwork (or select Request Artwork) and Master Audio to create a release"
                          : !hasCoverReady
                          ? "Upload Cover Artwork or switch to Request Artwork"
                          : !hasAudioReady
                          ? "Upload Master Audio to create a release"
                          : undefined
                      }
                      className="bg-theme-accent rounded-xl px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {isSubmitting
                        ? "Creating & Uploading..."
                        : newCoverMode === "request"
                        ? "Create Release & Request Artwork"
                        : "Create & Launch Release"}
                    </button>
                  </div>
                </>
              );
            })()}
          </form>
        </div>
      )}

    </div>
  );
}
