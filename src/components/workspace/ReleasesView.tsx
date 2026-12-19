import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  Plus,
  Calendar,
  Layers,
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
  FileAudio,
  Archive,
  Edit3,
  Sparkles,
  Clock,
  Check,
  Image as ImageIcon,
  MoreHorizontal,
  Download,
  ExternalLink,
  Package,
  Copy,
  Link2,
  Share2,
  Trash2,
  Mic2,
} from "lucide-react";
import {
  ArtistReleasePlan,
  CanonicalRolloutStage,
  CollaboratorCreditItem,
  PlaylistPitchItem,
  Release,
  ReleaseAudioHookAngle,
  ReleaseDeliverableStatus,
  ReleaseDspLinks,
  ReleaseTrack,
} from "../../types";
import {
  DeliverablesGridSkeleton,
  ReleasesListGridSkeleton,
  useDelayedLoading,
} from "../skeletons/ModuleSkeletons";
import { ReleaseCampaignKitPanel } from "./ReleaseCampaignKitPanel";
import { BundlePackThumbnail } from "./BundlePackThumbnail";
import { resolveCanonicalReleaseCover } from "../../utils/canonicalCover";
import { GenreSelector } from "./GenreSelector";

type ReleaseStatusFilter = "all" | "draft" | "upcoming" | "active" | "released" | "archived";

const STAGE_META: { id: CanonicalRolloutStage; label: string; subtitle: string }[] = [
  { id: "foundation", label: "1. Foundation", subtitle: "Artwork, messaging, creative setup" },
  { id: "pre_release", label: "2. Pre-release", subtitle: "Announcements, teasers, pre-saves" },
  { id: "release_day", label: "3. Release Day", subtitle: "Launch visuals, vertical clips, link assets" },
  { id: "post_release", label: "4. Post-release", subtitle: "Lyric moments, performance snippets, stories" },
];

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
    createRelease,
    updateRelease,
    rescheduleRelease,
    deleteRelease,
    archiveRelease,
    cancelRelease,
    submitStudioRequest,
    refreshWorkspace,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();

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
  const [statusFilter, setStatusFilter] = useState<ReleaseStatusFilter>("all");
  const [genreFilter, setGenreFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Canonical list vs detail mode
  const [viewMode, setViewMode] = useState<"list" | "detail">(() =>
    workspaceNavIntent?.releaseId ? "detail" : "list"
  );
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(
    workspaceNavIntent?.releaseId || activeReleaseId || null
  );
  const [showCompletedStageItems, setShowCompletedStageItems] = useState(false);
  const [showManageMenu, setShowManageMenu] = useState(false);
  const manageMenuRef = useRef<HTMLDivElement | null>(null);

  // Consolidated Launch & Plan State
  const [releasePlan, setReleasePlan] = useState<ArtistReleasePlan | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const activeFetchSeqRef = useRef(0);
  const [requestingKey, setRequestingKey] = useState<string | null>(null);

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
  const [audioError, setAudioError] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [audioStreamUrl, setAudioStreamUrl] = useState<string | null>(null);
  const [audioStreamLoadingId, setAudioStreamLoadingId] = useState<string | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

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
  const [newCoverMode, setNewCoverMode] = useState<"upload" | "dropped" | "request">("upload");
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
  const [selectedDroppedCoverId, setSelectedDroppedCoverId] = useState<string | null>(null);
  const [newCoverRequestNotes, setNewCoverRequestNotes] = useState("");
  const [showDetailDroppedCoverPicker, setShowDetailDroppedCoverPicker] = useState(false);
  const [attachingDroppedCoverId, setAttachingDroppedCoverId] = useState<string | null>(null);
  const [requestingDetailCover, setRequestingDetailCover] = useState(false);
  const [newAudioFiles, setNewAudioFiles] = useState<File[]>([]);
  const [newReleaseValidationError, setNewReleaseValidationError] = useState<string | null>(null);
  const [newAutoSeedStarterWorkflow, setNewAutoSeedStarterWorkflow] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Streaming & Release Links State
  const [distStatus, setDistStatus] = useState<"not_started" | "pending_delivery" | "submitted" | "live">("not_started");
  const [distPreSaveUrl, setDistPreSaveUrl] = useState("");
  const [distSmartLinkUrl, setDistSmartLinkUrl] = useState("");
  const [distDspLinks, setDistDspLinks] = useState<ReleaseDspLinks>({});
  const [savingDistLinks, setSavingDistLinks] = useState(false);

  // Release Promotion & Pitching State
  const [promoWorkflowTab, setPromoWorkflowTab] = useState<"share" | "pitch" | "credits" | "hook">("share");
  const [shareCopiedKey, setShareCopiedKey] = useState<string | null>(null);
  const [newPitchName, setNewPitchName] = useState("");
  const [newPitchCurator, setNewPitchCurator] = useState("");
  const [newPitchPlatform, setNewPitchPlatform] = useState("Spotify");
  const [newPitchNotes, setNewPitchNotes] = useState("");
  const [newCollabName, setNewCollabName] = useState("");
  const [newCollabRole, setNewCollabRole] = useState("Featured Artist");
  const [newCollabHandle, setNewCollabHandle] = useState("");
  const [hookForm, setHookForm] = useState<ReleaseAudioHookAngle>({});
  const [savingPromoWorkflow, setSavingPromoWorkflow] = useState(false);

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
    if (!isNewReleaseModalOpen) {
      setNewArtist(dnaArtistName);
      setNewGenre(dnaGenre);
      setNewSecondaryGenres(dnaSecondaryGenres);
      setNewReleaseValidationError(null);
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

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    for (const r of mergedReleases) {
      const g = (r.primaryGenre || r.genre || "").trim();
      if (g) set.add(g);
    }
    return Array.from(set);
  }, [mergedReleases]);

  const filteredReleases = useMemo(() => {
    return mergedReleases.filter((r) => {
      const lifecycle = getLifecycleInfo(r);
      if (statusFilter !== "all" && lifecycle.filterKey !== statusFilter) return false;
      if (genreFilter !== "all") {
        const primary = (r.primaryGenre || r.genre || "").toLowerCase();
        const secs = [...(r.secondaryGenres || []), ...(r.subgenres || [])].map((s) =>
          s.toLowerCase()
        );
        if (primary !== genreFilter.toLowerCase() && !secs.includes(genreFilter.toLowerCase())) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !r.title.toLowerCase().includes(q) &&
          !(r.artistName || "").toLowerCase().includes(q) &&
          !(r.primaryGenre || r.genre || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [mergedReleases, statusFilter, genreFilter, searchQuery]);

  const selectedRelease = useMemo(
    () => mergedReleases.find((r) => r.id === selectedReleaseId) || null,
    [mergedReleases, selectedReleaseId]
  );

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
    setIsLoadingPlan(true);
    try {
      const planRes = await api.releases.getPlan(activeWorkspace.id, selectedRelease.id).catch(() => null);
      if (activeFetchSeqRef.current !== fetchSeq) return;
      setReleasePlan(planRes?.plan || null);
    } finally {
      if (activeFetchSeqRef.current === fetchSeq) {
        setIsLoadingPlan(false);
      }
    }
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
    setPlayingTrackId(null);
    setAudioStreamUrl(null);
    setAudioUploadProgress(0);
  }, [loadReleaseWorkspaceData]);

  useEffect(() => {
    if (!selectedRelease) return;
    setDistStatus(selectedRelease.distributionStatus || "not_started");
    setDistPreSaveUrl(selectedRelease.preSaveUrl || selectedRelease.preSaveLink || selectedRelease.smartLinks?.presave || "");
    setDistSmartLinkUrl(selectedRelease.smartLinkUrl || selectedRelease.streamingLink || selectedRelease.smartLinks?.custom || "");
    setDistDspLinks({
      spotify: selectedRelease.dspLinks?.spotify || selectedRelease.smartLinks?.spotify || "",
      appleMusic: selectedRelease.dspLinks?.appleMusic || selectedRelease.smartLinks?.appleMusic || "",
      youtube: selectedRelease.dspLinks?.youtube || selectedRelease.smartLinks?.youtubeMusic || selectedRelease.smartLinks?.youtube || "",
      audiomack: selectedRelease.dspLinks?.audiomack || selectedRelease.smartLinks?.audiomack || "",
      boomplay: selectedRelease.dspLinks?.boomplay || selectedRelease.smartLinks?.boomplay || "",
      deezer: selectedRelease.dspLinks?.deezer || selectedRelease.smartLinks?.deezer || "",
      tidal: selectedRelease.dspLinks?.tidal || selectedRelease.smartLinks?.tidal || "",
      distributorUrl: selectedRelease.dspLinks?.distributorUrl || "",
    });
    setHookForm(selectedRelease.audioHookAngle || {});
  }, [selectedRelease?.id, selectedRelease?.updatedAt]);

  const handleSaveDistributionLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease?.id) return;
    setSavingDistLinks(true);
    try {
      const cleanDsp: ReleaseDspLinks = {};
      for (const [k, v] of Object.entries(distDspLinks)) {
        const trimmed = typeof v === "string" ? v.trim() : "";
        if (trimmed) (cleanDsp as Record<string, string>)[k] = trimmed;
      }
      await updateRelease(selectedRelease.id, {
        distributionStatus: distStatus,
        preSaveUrl: distPreSaveUrl.trim() || undefined,
        smartLinkUrl: distSmartLinkUrl.trim() || undefined,
        dspLinks: cleanDsp,
      });
      await loadAllReleases();
      onNotify("Streaming & release links saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save release links", "error");
    } finally {
      setSavingDistLinks(false);
    }
  };

  const handleCopyPromoText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setShareCopiedKey(key);
      setTimeout(() => setShareCopiedKey((prev) => (prev === key ? null : prev)), 1800);
      onNotify(`${label} copied.`, "success");
    } catch {
      onNotify("Clipboard copy unavailable.", "error");
    }
  };

  const handleAddPlaylistPitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease?.id || !newPitchName.trim()) return;
    setSavingPromoWorkflow(true);
    try {
      const curatorOrChannel = [newPitchPlatform.trim(), newPitchCurator.trim()].filter(Boolean).join(" · ") || undefined;
      const nextItem: PlaylistPitchItem = {
        id: `pitch_${Date.now().toString(36)}`,
        targetPlaylist: newPitchName.trim(),
        curatorOrChannel,
        pitchAngle: newPitchNotes.trim() || "Editorial & mood fit",
        status: "planned",
        notes: newPitchNotes.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      const updated = [...(selectedRelease.playlistPitches || []), nextItem];
      await updateRelease(selectedRelease.id, { playlistPitches: updated });
      setNewPitchName("");
      setNewPitchCurator("");
      setNewPitchNotes("");
      await loadAllReleases();
      onNotify("Playlist pitch target added.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to add playlist pitch", "error");
    } finally {
      setSavingPromoWorkflow(false);
    }
  };

  const handleUpdatePitchStatus = async (pitchId: string, status: PlaylistPitchItem["status"]) => {
    if (!selectedRelease?.id) return;
    setSavingPromoWorkflow(true);
    try {
      const updated = (selectedRelease.playlistPitches || []).map((p) =>
        p.id === pitchId
          ? {
              ...p,
              status,
              updatedAt: new Date().toISOString(),
            }
          : p
      );
      await updateRelease(selectedRelease.id, { playlistPitches: updated });
      await loadAllReleases();
    } catch (err: any) {
      onNotify(err?.message || "Failed to update pitch status", "error");
    } finally {
      setSavingPromoWorkflow(false);
    }
  };

  const handleRemovePitch = async (pitchId: string) => {
    if (!selectedRelease?.id) return;
    setSavingPromoWorkflow(true);
    try {
      const updated = (selectedRelease.playlistPitches || []).filter((p) => p.id !== pitchId);
      await updateRelease(selectedRelease.id, { playlistPitches: updated });
      await loadAllReleases();
    } catch (err: any) {
      onNotify(err?.message || "Failed to remove pitch entry", "error");
    } finally {
      setSavingPromoWorkflow(false);
    }
  };

  const handleAddCollaboratorCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease?.id || !newCollabName.trim()) return;
    setSavingPromoWorkflow(true);
    try {
      const nextCredit: CollaboratorCreditItem = {
        id: `cred_${Date.now().toString(36)}`,
        name: newCollabName.trim(),
        role: newCollabRole.trim() || "Collaborator",
        handle: newCollabHandle.trim() || undefined,
        shareStatus: "pending",
      };
      const updated = [...(selectedRelease.collaboratorCredits || []), nextCredit];
      await updateRelease(selectedRelease.id, { collaboratorCredits: updated });
      setNewCollabName("");
      setNewCollabHandle("");
      await loadAllReleases();
      onNotify("Collaborator credit added.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to add collaborator credit", "error");
    } finally {
      setSavingPromoWorkflow(false);
    }
  };

  const handleCycleCreditStatus = async (creditId: string) => {
    if (!selectedRelease?.id) return;
    setSavingPromoWorkflow(true);
    try {
      const order: Array<"pending" | "ready" | "shared"> = ["pending", "ready", "shared"];
      const updated = (selectedRelease.collaboratorCredits || []).map((c) => {
        if (c.id !== creditId) return c;
        const curr = c.shareStatus || "pending";
        const next = order[(order.indexOf(curr) + 1) % order.length];
        return { ...c, shareStatus: next };
      });
      await updateRelease(selectedRelease.id, { collaboratorCredits: updated });
      await loadAllReleases();
    } catch (err: any) {
      onNotify(err?.message || "Failed to update collaborator share state", "error");
    } finally {
      setSavingPromoWorkflow(false);
    }
  };

  const handleRemoveCredit = async (creditId: string) => {
    if (!selectedRelease?.id) return;
    setSavingPromoWorkflow(true);
    try {
      const updated = (selectedRelease.collaboratorCredits || []).filter((c) => c.id !== creditId);
      await updateRelease(selectedRelease.id, { collaboratorCredits: updated });
      await loadAllReleases();
    } catch (err: any) {
      onNotify(err?.message || "Failed to remove credit", "error");
    } finally {
      setSavingPromoWorkflow(false);
    }
  };

  const handleSaveAudioHookAngle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease?.id) return;
    setSavingPromoWorkflow(true);
    try {
      await updateRelease(selectedRelease.id, {
        audioHookAngle: {
          hookTimestamp: hookForm.hookTimestamp?.trim() || undefined,
          hookDurationSec: hookForm.hookDurationSec ? Number(hookForm.hookDurationSec) : undefined,
          hookLine: hookForm.hookLine?.trim() || undefined,
          campaignAngle: hookForm.campaignAngle?.trim() || undefined,
          beatNotes: hookForm.beatNotes?.trim() || undefined,
        },
      });
      await loadAllReleases();
      onNotify("Short-form audio hook & rollout angle saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save audio hook angle", "error");
    } finally {
      setSavingPromoWorkflow(false);
    }
  };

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

  const ALLOWED_AUDIO_EXTS = [".mp3", ".wav", ".flac", ".m4a", ".aac"];
  const validateClientAudioFile = (file: File): string | null => {
    const lower = file.name.toLowerCase();
    if (!ALLOWED_AUDIO_EXTS.some((ext) => lower.endsWith(ext))) {
      return "Unsupported format. Please upload .mp3, .wav, .flac, .m4a, or .aac audio.";
    }
    if (file.size === 0) return "Selected audio file is empty.";
    if (file.size > 50 * 1024 * 1024) return "Audio file exceeds the 50 MB single-file upload limit.";
    return null;
  };

  const formatAudioBytes = (bytes?: number) => {
    if (!bytes || bytes <= 0) return "—";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // --- Track Handlers ---
  const handleTrackFilesUpload = async (files: FileList | File[], targetTrackId?: string) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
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
    setAudioError(null);
    setAudioUploading(true);
    setAudioUploadProgress(5);
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        await api.releases.uploadTrack(activeWorkspace.id, selectedRelease.id, file, {
          ...(targetTrackId ? { trackId: targetTrackId } : {}),
          trackTitle: file.name.replace(/\.[^/.]+$/, ""),
          onProgress: (pct) => {
            setAudioUploadProgress(Math.round(((i + pct / 100) / list.length) * 100));
          },
        });
      }
      setPlayingTrackId(null);
      setAudioStreamUrl(null);
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
      onNotify(
        targetTrackId
          ? "Track audio replaced cleanly."
          : `${list.length} track${list.length > 1 ? "s" : ""} uploaded to "${selectedRelease.title}".`,
        "success"
      );
    } catch (err: any) {
      const msg = err?.message || "Failed to upload audio track";
      setAudioError(msg);
      onNotify(msg, "error");
    } finally {
      setAudioUploading(false);
      if (audioFileInputRef.current) audioFileInputRef.current.value = "";
    }
  };

  const handlePlayTrack = async (track: ReleaseTrack) => {
    if (!activeWorkspace?.id || !track.audioAssetId) return;
    if (playingTrackId === track.id && audioStreamUrl) {
      setPlayingTrackId(null);
      setAudioStreamUrl(null);
      return;
    }
    setAudioStreamLoadingId(track.id);
    setAudioError(null);
    try {
      const res = await api.releases.getMasterAudioStreamUrl(activeWorkspace.id, track.audioAssetId);
      setPlayingTrackId(track.id);
      setAudioStreamUrl(res.streamUrl);
    } catch (err: any) {
      const msg = err?.message || "Could not authorize private audio playback";
      setAudioError(msg);
      onNotify(msg, "error");
    } finally {
      setAudioStreamLoadingId(null);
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

  const coverJob = releasePlan?.activeJobs.find(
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

  // --- Deliverable Commissioning (non-cover items) ---
  const handleRequestDeliverable = async (item: ArtistReleasePlan["deliverables"][number]) => {
    if (!selectedRelease) return;
    if (item.isCoverMilestone) {
      coverInputRef.current?.click();
      return;
    }
    if (!item.unlocked) {
      onNotify(
        item.lockReason || "Upload or approve Cover Artwork first to unlock visual rollout deliverables.",
        "error"
      );
      return;
    }
    const linkedAudioId = releaseTracks[0]?.audioAssetId || selectedRelease.masterAudioAssetId;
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
      onNotify(`Requested "${item.title}" for "${selectedRelease.title}".`, "success");
      await loadReleaseWorkspaceData();
    } catch (err: any) {
      onNotify(err?.message || "Failed to request deliverable", "error");
    } finally {
      setRequestingKey(null);
    }
  };

  // --- New Release Handler (Upload cover, pick dropped cover, or request Studio cover & wait) ---
  const handleCreateRelease = async (e?: React.FormEvent, asDraft = false) => {
    e?.preventDefault();
    setNewReleaseValidationError(null);
    if (!newTitle.trim()) {
      setNewReleaseValidationError("Please enter a release title.");
      onNotify("Please enter a release title", "error");
      return;
    }

    const requestingStudioCover = !asDraft && newCoverMode === "request";

    if (!asDraft && !requestingStudioCover) {
      const missing: string[] = [];
      if (newCoverMode === "upload" && !newCoverFile) {
        missing.push("Cover Artwork (PNG, JPEG, or WEBP)");
      } else if (newCoverMode === "dropped" && !selectedDroppedCoverId) {
        missing.push("an available Dropped Music Cover Art");
      }
      if (newAudioFiles.length === 0) missing.push("at least one Master Audio track");
      if (missing.length > 0) {
        const msg = `To launch immediately, please attach ${missing.join(" and ")}. You can also request Studio Cover Art or save as a draft.`;
        setNewReleaseValidationError(msg);
        onNotify(msg, "error");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const targetDate =
        newReleaseDate || new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
      const resolvedPrimaryGenre = newGenre.trim() || dnaGenre || "Afro-Fusion";
      const created = await createRelease({
        title: newTitle.trim(),
        artistName: newArtist.trim() || dnaArtistName || "Artist",
        releaseType: newReleaseType,
        releaseDate: targetDate,
        genre: resolvedPrimaryGenre,
        primaryGenre: resolvedPrimaryGenre,
        secondaryGenres: newSecondaryGenres,
        subgenres: newSecondaryGenres,
        status: "planning",
        coverStatus: "not_requested",
        featuredArtists: newFeaturedArtists
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        songStory: newSongStory.trim(),
        creativeNotes:
          [newCreativeNotes.trim(), newCoverRequestNotes.trim()].filter(Boolean).join("\n\n") || "",
        lyrics: { fullText: newLyrics.trim() },
        assetKitStatus: {},
        autoSeedStarterWorkflow: newAutoSeedStarterWorkflow,
      } as any);

      let coverReady = false;
      let coverRequested = false;
      let uploadedTracks = 0;

      if (created?.id && activeWorkspace?.id) {
        if (newCoverMode === "upload" && newCoverFile) {
          await api.releases.uploadCover(activeWorkspace.id, created.id, newCoverFile);
          coverReady = true;
        } else if (newCoverMode === "dropped" && selectedDroppedCoverId) {
          await api.releases.attachCoverFromAsset(
            activeWorkspace.id,
            created.id,
            selectedDroppedCoverId
          );
          coverReady = true;
        } else if (requestingStudioCover) {
          const briefLines = [
            `Cover Artwork brief for "${newTitle.trim()}" (${newReleaseType}) by ${newArtist.trim() || dnaArtistName || "Artist"}`,
            `Genre: ${newGenre.trim() || dnaGenre || "Independent"}`,
            newSongStory.trim() ? `Song Story: ${newSongStory.trim()}` : null,
            newCoverRequestNotes.trim()
              ? `Cover Visual Direction: ${newCoverRequestNotes.trim()}`
              : "Cover Visual Direction: Craft a 3000x3000px music cover matching Artist DNA and song story.",
          ].filter(Boolean);

          await submitStudioRequest({
            title: `Cover Artwork: ${newTitle.trim()}`,
            serviceId: "cover_artwork",
            serviceName: "Cover Artwork",
            requestType: "cover_artwork",
            releaseId: created.id,
            releaseAssetKey: "cover_artwork",
            assignedStudio: "artwork",
            deadline: targetDate,
            briefDetails: briefLines.join("\n"),
            priority: "high",
            metadata: {
              releaseId: created.id,
              releaseTitle: newTitle.trim(),
              releaseAssetKey: "cover_artwork",
              artworkPurpose: "cover_artwork",
            },
          } as any);
          coverRequested = true;
        }

        for (const f of newAudioFiles) {
          await api.releases.uploadTrack(activeWorkspace.id, created.id, f, {
            trackTitle: f.name.replace(/\.[^/.]+$/, ""),
          });
          uploadedTracks++;
        }

        if (!asDraft && coverReady && uploadedTracks > 0) {
          await updateRelease(created.id, {
            status: "in_production",
            requireCoreAssets: true,
          } as any);
        }
        await refreshWorkspace();
      }

      onNotify(
        coverRequested
          ? `Release "${newTitle.trim()}" created & paused waiting for Cover Artwork from Studio.`
          : asDraft
          ? `Draft "${newTitle.trim()}" saved.`
          : `Release "${newTitle.trim()}" created with Cover Artwork and ${uploadedTracks} Master Track${uploadedTracks > 1 ? "s" : ""}.`,
        "success"
      );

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
      setNewCoverFile(null);
      setSelectedDroppedCoverId(null);
      setNewCoverRequestNotes("");
      setNewAudioFiles([]);
      setNewReleaseValidationError(null);
      setNewAutoSeedStarterWorkflow(true);
      await loadAllReleases();
      if (created?.id) {
        setSelectedReleaseId(created.id);
        setActiveReleaseId(created.id);
        setViewMode("detail");
      }
    } catch (err: any) {
      const msg = err?.message || "Failed to create release";
      setNewReleaseValidationError(msg);
      onNotify(msg, "error");
    } finally {
      setIsSubmitting(false);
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

  const formatDeliverableStatus = (
    st: ReleaseDeliverableStatus | string | undefined,
    opts?: { unlocked?: boolean; includedByTier?: boolean }
  ) => {
    if (!opts?.unlocked && (st === "not_requested" || !st)) {
      return {
        label: "Needs Input",
        cls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
      };
    }
    switch (st) {
      case "delivered":
      case "approved":
        return {
          label: "Approved / Final",
          cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
        };
      case "awaiting_review":
        return {
          label: "Locked — Pending Admin Approval",
          cls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
        };
      case "revision_requested":
        return {
          label: "Needs Input",
          cls: "bg-rose-500/15 text-rose-400 border-rose-500/30",
        };
      case "in_production":
      case "requested":
        return {
          label: "In Progress",
          cls: "bg-sky-500/15 text-sky-400 border-sky-500/30",
        };
      default:
        return opts?.includedByTier
          ? {
              label: "In Progress",
              cls: "bg-sky-500/12 text-sky-300 border-sky-500/25",
            }
          : {
              label: "Available",
              cls: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]",
            };
    }
  };

  const isPlanSwitching = Boolean(selectedRelease && releasePlan?.releaseId !== selectedRelease.id);
  const showDelayedPlanSkeleton = useDelayedLoading(isLoadingPlan && (!releasePlan || isPlanSwitching), 90);
  const showPlanSkeleton = (isLoadingPlan && isPlanSwitching) || showDelayedPlanSkeleton;
  const activeReleasePlan = isPlanSwitching ? null : releasePlan;
  const activeCoverJob = activeReleasePlan?.activeJobs.find(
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

  const selectedReadiness = selectedRelease
    ? getReleaseReadinessProgress(selectedRelease)
    : { completed: 0, total: 5, pct: 0, criteria: [] };

  const deliverablesByStage = useMemo(() => {
    const items = (activeReleasePlan?.deliverables || []).filter((d) => !d.isCoverMilestone);
    return STAGE_META.map((stage) => ({
      ...stage,
      items: items.filter((d) => (d.stage || "pre_release") === stage.id),
    }));
  }, [activeReleasePlan?.deliverables]);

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
        <div className="space-y-5">
          <div className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-7 space-y-4">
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${mergedReleases.length})` },
                    { id: "draft", label: "Draft / Needs Input" },
                    { id: "active", label: "Active" },
                    { id: "released", label: "Released" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      statusFilter === f.id
                        ? "bg-theme-accent text-white"
                        : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {availableGenres.length > 1 && (
                <select
                  aria-label="Filter releases by genre"
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value)}
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer"
                >
                  <option value="all">All Genres</option>
                  {availableGenres.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              )}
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
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5">
              {filteredReleases.map((release) => {
                const lifecycle = getLifecycleInfo(release);
                const progress = getReleaseReadinessProgress(release);
                const cardCoverUrl = resolveCanonicalReleaseCover({ release, assets }).canonicalUrl;
                const tracksCount = Array.isArray(release.tracks)
                  ? release.tracks.length
                  : release.masterAudioAssetId || release.audioAssetId
                  ? 1
                  : 0;
                return (
                  <article
                    key={release.id}
                    className="group rounded-2xl sm:rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] transition-all overflow-hidden flex flex-col justify-between shadow-sm min-w-0"
                  >
                    <div className="flex flex-col items-stretch">
                      <div className="relative w-full aspect-square bg-[#23232A] border-b border-[var(--bento-border)] overflow-hidden shrink-0">
                        <ProgressiveArtworkImage
                          src={cardCoverUrl}
                          alt={release.title}
                          fallback={
                            <div className="flex flex-col items-center justify-center gap-1.5 p-3 sm:p-6 text-center text-zinc-400">
                              <Disc3 className="w-7 h-7 sm:w-10 sm:h-10 opacity-75" />
                              <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest">
                                Artwork Pending
                              </span>
                            </div>
                          }
                        />
                        <span
                          className={`inline-block absolute top-2 right-2 sm:top-3 sm:right-3 rounded-lg border px-1.5 sm:px-2 py-0.5 font-mono text-[9px] sm:text-[10px] font-bold uppercase backdrop-blur-md ${lifecycle.cls}`}
                        >
                          {lifecycle.label}
                        </span>
                        <span className="inline-block absolute bottom-2 left-2 sm:bottom-3 sm:left-3 rounded-lg border border-white/15 bg-black/70 px-2 sm:px-2.5 py-0.5 sm:py-1 font-mono text-[9px] sm:text-[10px] font-bold uppercase text-white">
                          {release.releaseType || "Single"}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0 p-2.5 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3">
                        <div className="space-y-0.5 sm:space-y-1">
                          <h3 className="font-['Space_Grotesk'] text-sm sm:text-lg font-bold text-[var(--bento-text)] truncate">
                            {release.title}
                          </h3>
                          <p className="text-[11px] sm:text-xs font-medium text-[var(--bento-muted)] truncate">
                            {release.artistName}
                            {release.featuredArtists?.length
                              ? ` ft. ${release.featuredArtists.join(", ")}`
                              : ""}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-[var(--bento-subtle)] font-mono">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span className="truncate">{release.releaseDate || "Date TBA"}</span>
                          </span>
                          <span className="shrink-0">
                            {tracksCount} track{tracksCount === 1 ? "" : "s"}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] sm:text-[11px] tabular-nums">
                            <span className="font-semibold text-[var(--bento-muted)]">
                              Readiness
                            </span>
                            <span className="font-mono font-bold text-[var(--bento-text)]">
                              {progress.pct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--accent-color)] transition-all"
                              style={{ width: `${progress.pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-2.5 pb-2.5 sm:px-5 sm:pb-5 pt-0">
                      <button
                        type="button"
                        onClick={() => openReleaseDetail(release)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 sm:px-4 py-2 sm:py-2.5 min-h-[40px] text-[11px] sm:text-xs font-bold text-white cursor-pointer whitespace-nowrap"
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
                    <span className="font-bold text-[var(--bento-text)] shrink-0">
                      {getLifecycleInfo(selectedRelease).label}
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
                      {selectedRelease.featuredArtists?.length
                        ? ` ft. ${selectedRelease.featuredArtists.join(", ")}`
                        : ""}
                    </p>
                  </div>

                  {/* Desktop Launch Readiness Strip */}
                  <div className="hidden sm:block space-y-1.5 pt-1 max-w-lg">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-[var(--bento-muted)] font-semibold uppercase tracking-[0.12em]">
                        Launch Readiness
                      </span>
                      <span className="font-bold text-[var(--bento-text)]">
                        {selectedReadiness.pct}% ({selectedReadiness.completed}/{selectedReadiness.total})
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
                      {Array.from({ length: selectedReadiness.total }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-1.5 rounded-full transition-colors ${
                            idx < selectedReadiness.completed
                              ? "bg-[var(--accent-color)]"
                              : "bg-[var(--bento-elevated)]"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Launch Readiness Strip */}
              <div className="sm:hidden space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-[var(--bento-muted)] font-semibold uppercase tracking-[0.1em]">
                    Launch Readiness
                  </span>
                  <span className="font-bold text-[var(--bento-text)]">
                    {selectedReadiness.pct}% ({selectedReadiness.completed}/{selectedReadiness.total})
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
                  {Array.from({ length: selectedReadiness.total }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full transition-colors ${
                        idx < selectedReadiness.completed
                          ? "bg-[var(--accent-color)]"
                          : "bg-[var(--bento-elevated)]"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* 4-Cell Editorial Spec Strip (Clean, Scannable Studio Data) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-xl border border-[var(--bento-border)] bg-[var(--bento-border)] overflow-hidden">
                <div className="bg-[var(--bento-bg)]/60 px-3 py-2.5">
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

                <div className="bg-[var(--bento-bg)]/60 px-3 py-2.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                    Master Tracks
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--bento-text)] tabular-nums">
                    {releaseTracks.length} track{releaseTracks.length === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="bg-[var(--bento-bg)]/60 px-3 py-2.5">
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

                <div className="bg-[var(--bento-bg)]/60 px-3 py-2.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                    Distribution
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--bento-text)] truncate">
                    {selectedRelease.distributionStatus === "live"
                      ? "Live on DSPs"
                      : selectedRelease.distributionStatus === "submitted"
                        ? "Submitted to DSPs"
                        : selectedRelease.distributionStatus === "pending_delivery"
                          ? "Pending URI"
                          : selectedRelease.preSaveUrl || selectedRelease.preSaveLink
                            ? "Pre-Save Active"
                            : selectedRelease.smartLinkUrl ||
                                selectedRelease.streamingLink ||
                                Object.values(selectedRelease.dspLinks || {}).some(Boolean) ||
                                Object.values(selectedRelease.smartLinks || {}).some(Boolean)
                              ? "Links Connected"
                              : "Not Connected"}
                  </p>
                </div>
              </div>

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
                          <button
                            type="button"
                            disabled={audioUploading}
                            onClick={() => audioFileInputRef.current?.click()}
                            className="rounded-lg border border-amber-400/40 bg-black/25 px-3 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer disabled:opacity-50"
                          >
                            {audioUploading ? `Uploading (${audioUploadProgress}%)` : "Upload Audio"}
                          </button>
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
          <div className="space-y-5">
            {activeWorkspace?.id && (
              <ReleaseCampaignKitPanel
                key={selectedRelease.id}
                workspaceId={activeWorkspace.id}
                release={selectedRelease}
                onNotify={onNotify}
                onUpdated={async () => {
                  await refreshWorkspace();
                  await loadReleaseWorkspaceData();
                }}
              />
            )}

            {/* Cover Proof Review or Revision Proof History (shown strictly when proofs exist) */}
            {coverJob &&
              (coverMilestoneStatus === "awaiting_review" ||
                coverMilestoneStatus === "revision_requested" ||
                canonicalCover.revisionProofs.length > 0) && (
                <div className="bento-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-bold">
                        Proof Review &amp; Archive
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

            {/* Master Audio Tracks Strip */}
            {releaseTracks.length > 0 && (
              <div className="bento-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <FileAudio className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span>Master Audio ({releaseTracks.length} track{releaseTracks.length === 1 ? "" : "s"})</span>
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={audioUploading}
                    onClick={() => audioFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{audioUploading ? `Uploading (${audioUploadProgress}%)` : "Add Audio Track"}</span>
                  </button>
                </div>

                {audioError && (
                  <p className="text-xs text-rose-400">{audioError}</p>
                )}

                <div className="divide-y divide-[var(--bento-border)]">
                  {releaseTracks.map((tr) => (
                    <div key={tr.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            disabled={audioStreamLoadingId === tr.id}
                            onClick={() => void handlePlayTrack(tr)}
                            className="w-8 h-8 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center text-[var(--accent-pill-text)] cursor-pointer shrink-0"
                            title={playingTrackId === tr.id ? "Stop" : "Play preview"}
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                              {tr.trackNumber}. {tr.title}
                            </p>
                            <p className="text-[10px] font-mono text-[var(--bento-subtle)]">
                              {tr.format || "AUDIO"} · {formatAudioBytes(tr.sizeBytes)}
                            </p>
                          </div>
                        </div>
                      </div>
                      {playingTrackId === tr.id && audioStreamUrl && (
                        <audio controls autoPlay src={audioStreamUrl} className="w-full h-8" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Final Deliverables (Dedicated Approved / Final Section) */}
            {(() => {
              const completedAddOns = deliverablesByStage
                .flatMap((g) => g.items.map((it) => ({ ...it, stageLabel: g.label })))
                .filter((it) => it.status === "approved" || it.status === "delivered");
              const unlockedCampaignDeliverables = selectedRelease.campaignPackage?.deliverables || [];
              const unlockedPromoPosts = selectedRelease.campaignPackage?.promoPack?.posts || [];
              const campaignDelivered = Boolean(selectedRelease.campaignPackage?.delivered);
              const promoPackReady = Boolean(
                selectedRelease.campaignPackage?.promoPack?.enabled &&
                  (campaignDelivered || unlockedPromoPosts.length > 0)
              );
              const hasAnyFinal =
                Boolean(activeCoverUrl) ||
                releaseTracks.length > 0 ||
                campaignDelivered ||
                unlockedCampaignDeliverables.length > 0 ||
                unlockedPromoPosts.length > 0 ||
                completedAddOns.length > 0;
              if (!hasAnyFinal) return null;

              return (
                <section className="bento-card p-5 space-y-3.5" aria-label="Final Deliverables">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>Final Deliverables</span>
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)]">
                        Approved, final assets ready to download and publish for {selectedRelease.title}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.("promotion-deliverables")}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
                    >
                      <span>View All in Asset Vault</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {activeCoverUrl && (
                      <div className="rounded-xl border border-emerald-500/25 bg-[var(--bento-bg)] p-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={activeCoverUrl}
                            alt={`${selectedRelease.title} Cover`}
                            className="w-10 h-10 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                              Cover Artwork Master
                            </p>
                            <p className="text-[10px] font-mono text-emerald-400">
                              Approved / Final
                            </p>
                          </div>
                        </div>
                        <a
                          href={activeCoverUrl}
                          download
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] shrink-0 whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          <span>Save</span>
                        </a>
                      </div>
                    )}

                    {promoPackReady && activeWorkspace?.id && (
                      <div className="rounded-xl border border-emerald-500/25 bg-[var(--bento-bg)] p-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                            <Package className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                              10-Post 1080×1080 Promo Pack
                            </p>
                            <p className="text-[10px] font-mono text-emerald-400">
                              {unlockedPromoPosts.length >= 10
                                ? "Approved / Final · ZIP"
                                : `${unlockedPromoPosts.length}/10 Posters Unlocked`}
                            </p>
                          </div>
                        </div>
                        {unlockedPromoPosts.length >= 10 ? (
                          <button
                            type="button"
                            onClick={() =>
                              void api.releases.downloadPromoPackZip(
                                activeWorkspace.id,
                                selectedRelease.id
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-theme-accent px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            <span>ZIP</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigateSection?.("promotion-deliverables")}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <span>Open</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}

                    {unlockedCampaignDeliverables.slice(0, 6).map((item) => (
                      <div
                        key={`final-kit-${item.key}`}
                        className="rounded-xl border border-emerald-500/25 bg-[var(--bento-bg)] p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.visualPreviewUrl && (
                            <img
                              src={item.visualPreviewUrl}
                              alt={item.title}
                              className="w-10 h-10 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                              {item.title}
                            </p>
                            <p className="text-[10px] font-mono text-emerald-400 truncate">
                              Approved / Final · {item.stageLabel}
                            </p>
                          </div>
                        </div>
                        {activeWorkspace?.id && (
                          <button
                            type="button"
                            onClick={() =>
                              void api.releases.downloadCampaignExport(
                                activeWorkspace.id,
                                selectedRelease.id,
                                item.key,
                                "png"
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            <span>PNG</span>
                          </button>
                        )}
                      </div>
                    ))}

                    {completedAddOns.map((item) => (
                      <div
                        key={`final-${item.key}`}
                        className="rounded-xl border border-emerald-500/25 bg-[var(--bento-bg)] p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                            {item.title}
                          </p>
                          <p className="text-[10px] font-mono text-emerald-400 truncate">
                            Approved / Final · {item.format || item.stageLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateSection?.("promotion-deliverables")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span>Download</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {/* Streaming & Release Links */}
            <section className="bento-card p-5 space-y-4" aria-label="Streaming and Release Links">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[var(--accent-pill-text)]" />
                    <span>Streaming &amp; Release Links</span>
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Connect Pre-Save, Smart Link, and DSP URLs so public release hubs, SEO schema, and rollout copy stay accurate.
                  </p>
                </div>
                {selectedRelease.distributionVerifiedAt && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-mono text-emerald-400 shrink-0 whitespace-nowrap">
                    <ShieldCheck className="w-3 h-3" />
                    Verified {selectedRelease.distributionVerifiedAt.slice(0, 10)}
                  </span>
                )}
              </div>

              <form onSubmit={handleSaveDistributionLinks} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                      Distribution Status
                    </label>
                    <select
                      value={distStatus}
                      onChange={(e) => setDistStatus(e.target.value as any)}
                      className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="pending_delivery">Pending Delivery / URI</option>
                      <option value="submitted">Submitted to Distributor</option>
                      <option value="live">Live on DSPs</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                      Pre-Save URL
                    </label>
                    <input
                      type="url"
                      value={distPreSaveUrl}
                      onChange={(e) => setDistPreSaveUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                      Smart Link / Fan Hub URL
                    </label>
                    <input
                      type="url"
                      value={distSmartLinkUrl}
                      onChange={(e) => setDistSmartLinkUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {(
                    [
                      { key: "spotify", label: "Spotify" },
                      { key: "appleMusic", label: "Apple Music" },
                      { key: "youtube", label: "YouTube Music" },
                      { key: "audiomack", label: "Audiomack" },
                      { key: "boomplay", label: "Boomplay" },
                      { key: "deezer", label: "Deezer" },
                      { key: "tidal", label: "Tidal" },
                      { key: "distributorUrl", label: "Distributor / Direct" },
                    ] as const
                  ).map((field) => (
                    <div key={field.key}>
                      <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                        {field.label}
                      </label>
                      <input
                        type="url"
                        value={(distDspLinks[field.key] as string) || ""}
                        onChange={(e) =>
                          setDistDspLinks((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={`https://${field.key === "distributorUrl" ? "..." : `${field.key.toLowerCase()}.com/...`}`}
                        className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
                  <span className="text-[11px] text-[var(--bento-muted)]">
                    Links sync automatically to your public release page (/r/{selectedRelease.publicSlug || "slug"}) and KH / CULTURE dispatch.
                  </span>
                  <button
                    type="submit"
                    disabled={savingDistLinks}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingDistLinks ? "Saving Links..." : "Save Release Links"}</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Release Promotion & Pitching */}
            <section className="bento-card p-5 space-y-4" aria-label="Release Promotion and Pitching">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-[var(--accent-pill-text)]" />
                    <span>Release Promotion &amp; Pitching</span>
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Direct launch workflows beyond artwork—share copy, playlist pitches, collaborator credits, and your short-form audio hook.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "share", label: "Share Helper" },
                      { id: "pitch", label: `Playlist Pitching (${selectedRelease.playlistPitches?.length || 0})` },
                      { id: "credits", label: `Credits (${selectedRelease.collaboratorCredits?.length || 0})` },
                      { id: "hook", label: "Audio Hook" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPromoWorkflowTab(tab.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                        promoWorkflowTab === tab.id
                          ? "bg-theme-accent text-white"
                          : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {promoWorkflowTab === "share" && (() => {
                const publicPageUrl =
                  selectedRelease.publicEnabled && selectedRelease.publicSlug && typeof window !== "undefined"
                    ? `${window.location.origin}/r/${encodeURIComponent(selectedRelease.publicSlug)}`
                    : "";
                const shareTargetUrl =
                  distSmartLinkUrl ||
                  distDspLinks.spotify ||
                  distPreSaveUrl ||
                  publicPageUrl ||
                  "";
                const creditsText =
                  selectedRelease.collaboratorCredits && selectedRelease.collaboratorCredits.length > 0
                    ? `Credits: ${selectedRelease.collaboratorCredits
                        .map((c) => (c.handle ? `${c.name} (${c.handle})` : c.name))
                        .join(" · ")}`
                    : "";
                const captionText = [
                  `"${selectedRelease.title}" (${selectedRelease.releaseType || "Single"}) by ${selectedRelease.artistName}${
                    distStatus === "live"
                      ? " is OUT NOW everywhere."
                      : distPreSaveUrl
                        ? " is open for Pre-Save now."
                        : selectedRelease.releaseDate
                          ? ` drops ${selectedRelease.releaseDate}.`
                          : "."
                  }`,
                  hookForm.hookLine ? `“${hookForm.hookLine}”` : "",
                  creditsText,
                  shareTargetUrl ? `Listen / Pre-Save: ${shareTargetUrl}` : "",
                ]
                  .filter(Boolean)
                  .join("\n\n");

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-2.5">
                      <p className="text-[11px] font-mono uppercase text-[var(--bento-subtle)] font-bold">
                        Primary Share Link
                      </p>
                      <p className="text-xs text-[var(--bento-text)] font-mono break-all">
                        {shareTargetUrl || "Add a Smart Link, Pre-Save URL, or enable your Public Release Page above."}
                      </p>
                      {shareTargetUrl && (
                        <button
                          type="button"
                          onClick={() => void handleCopyPromoText(shareTargetUrl, "share_url", "Release link")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                        >
                          {shareCopiedKey === "share_url" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>Copy Link</span>
                        </button>
                      )}
                    </div>

                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-2.5">
                      <p className="text-[11px] font-mono uppercase text-[var(--bento-subtle)] font-bold">
                        Ready-to-Post Announcement Caption
                      </p>
                      <p className="text-xs text-[var(--bento-muted)] whitespace-pre-line leading-relaxed">
                        {captionText}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleCopyPromoText(captionText, "share_cap", "Announcement caption")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        {shareCopiedKey === "share_cap" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copy Launch Caption</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {promoWorkflowTab === "pitch" && (
                <div className="space-y-3">
                  <form onSubmit={handleAddPlaylistPitch} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      required
                      value={newPitchName}
                      onChange={(e) => setNewPitchName(e.target.value)}
                      placeholder="Playlist or editorial desk *"
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                    <input
                      type="text"
                      value={newPitchCurator}
                      onChange={(e) => setNewPitchCurator(e.target.value)}
                      placeholder="Curator / editor name"
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                    <input
                      type="text"
                      value={newPitchPlatform}
                      onChange={(e) => setNewPitchPlatform(e.target.value)}
                      placeholder="Platform (Spotify, Apple...)"
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newPitchNotes}
                        onChange={(e) => setNewPitchNotes(e.target.value)}
                        placeholder="Pitch angle / mood"
                        className="flex-1 min-w-0 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                      <button
                        type="submit"
                        disabled={savingPromoWorkflow}
                        className="rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </form>

                  {(selectedRelease.playlistPitches || []).length === 0 ? (
                    <p className="text-xs text-[var(--bento-muted)]">
                      No playlist or curator pitches logged yet. Track Spotify for Artists, Apple Music, or independent curator outreach here.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--bento-border)] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]">
                      {(selectedRelease.playlistPitches || []).map((pitch) => (
                        <div key={pitch.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--bento-text)]">
                              {pitch.targetPlaylist}
                              {pitch.curatorOrChannel ? ` · ${pitch.curatorOrChannel}` : ""}
                            </p>
                            <p className="text-[11px] text-[var(--bento-muted)]">
                              {pitch.pitchAngle || "Editorial pitch"}
                              {pitch.updatedAt ? ` · Updated ${pitch.updatedAt.slice(0, 10)}` : ""}
                              {pitch.notes && pitch.notes !== pitch.pitchAngle ? ` — ${pitch.notes}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={pitch.status}
                              disabled={savingPromoWorkflow}
                              onChange={(e) => void handleUpdatePitchStatus(pitch.id, e.target.value as any)}
                              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2 py-1 text-[11px] font-semibold text-[var(--bento-text)]"
                            >
                              <option value="planned">Planned</option>
                              <option value="pitched">Pitched</option>
                              <option value="added">Added</option>
                              <option value="declined">Declined</option>
                            </select>
                            <button
                              type="button"
                              disabled={savingPromoWorkflow}
                              onClick={() => void handleRemovePitch(pitch.id)}
                              className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-rose-400 cursor-pointer"
                              aria-label="Remove pitch"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {promoWorkflowTab === "credits" && (
                <div className="space-y-3">
                  <form onSubmit={handleAddCollaboratorCredit} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={newCollabName}
                      onChange={(e) => setNewCollabName(e.target.value)}
                      placeholder="Collaborator name *"
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                    <input
                      type="text"
                      required
                      value={newCollabRole}
                      onChange={(e) => setNewCollabRole(e.target.value)}
                      placeholder="Role (Producer, Mix, Feature...)"
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newCollabHandle}
                        onChange={(e) => setNewCollabHandle(e.target.value)}
                        placeholder="@social_handle (optional)"
                        className="flex-1 min-w-0 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                      <button
                        type="submit"
                        disabled={savingPromoWorkflow}
                        className="rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </form>

                  {(selectedRelease.collaboratorCredits || []).length === 0 ? (
                    <p className="text-xs text-[var(--bento-muted)]">
                      Add producers, engineers, featured artists, or visual directors so credits appear on your public release page and rollout announcements.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--bento-border)] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]">
                      {(selectedRelease.collaboratorCredits || []).map((cred) => (
                        <div key={cred.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--bento-text)]">
                              {cred.name} <span className="font-normal text-[var(--bento-muted)]">· {cred.role}</span>
                            </p>
                            {cred.handle && (
                              <p className="text-[11px] font-mono text-[var(--bento-subtle)]">{cred.handle}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={savingPromoWorkflow}
                              onClick={() => void handleCycleCreditStatus(cred.id)}
                              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[10px] font-mono uppercase text-[var(--bento-text)] cursor-pointer"
                            >
                              Kit: {cred.shareStatus || "pending"}
                            </button>
                            <button
                              type="button"
                              disabled={savingPromoWorkflow}
                              onClick={() => void handleRemoveCredit(cred.id)}
                              className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-rose-400 cursor-pointer"
                              aria-label="Remove collaborator credit"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {promoWorkflowTab === "hook" && (
                <form onSubmit={handleSaveAudioHookAngle} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                        Hook Timestamp
                      </label>
                      <input
                        type="text"
                        value={hookForm.hookTimestamp || ""}
                        onChange={(e) => setHookForm((p) => ({ ...p, hookTimestamp: e.target.value }))}
                        placeholder="e.g. 0:42"
                        className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                        Clip Duration (sec)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={90}
                        value={hookForm.hookDurationSec ?? ""}
                        onChange={(e) =>
                          setHookForm((p) => ({
                            ...p,
                            hookDurationSec: e.target.value ? Number(e.target.value) : undefined,
                          }))
                        }
                        placeholder="15"
                        className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                        Key Lyric / Vocal Cue
                      </label>
                      <input
                        type="text"
                        value={hookForm.hookLine || ""}
                        onChange={(e) => setHookForm((p) => ({ ...p, hookLine: e.target.value }))}
                        placeholder="Opening hook line for Reels / TikTok"
                        className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                        Short-Form Video Angle
                      </label>
                      <input
                        type="text"
                        value={hookForm.campaignAngle || ""}
                        onChange={(e) => setHookForm((p) => ({ ...p, campaignAngle: e.target.value }))}
                        placeholder="e.g. Late-night studio drive / POV lyric reveal"
                        className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                        Tempo / Beat Cue Notes
                      </label>
                      <input
                        type="text"
                        value={hookForm.beatNotes || ""}
                        onChange={(e) => setHookForm((p) => ({ ...p, beatNotes: e.target.value }))}
                        placeholder="e.g. Drop enters cleanly on bar 4"
                        className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingPromoWorkflow}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Mic2 className="w-3.5 h-3.5" />
                      <span>{savingPromoWorkflow ? "Saving..." : "Save Audio Hook Angle"}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Categorized Release Rollout Deliverables (Pre-staged by phase, preserving pack thumbnails) */}
            {(() => {
              const allStageItems = deliverablesByStage.flatMap((stageGroup) =>
                stageGroup.items.map((item) => ({
                  ...item,
                  stageLabel: stageGroup.label,
                }))
              );
              const activeStages = deliverablesByStage
                .map((stageGroup) => ({
                  ...stageGroup,
                  items: stageGroup.items.filter(
                    (it) => it.status !== "approved" && it.status !== "delivered"
                  ),
                }))
                .filter((g) => g.items.length > 0);
              const completedStageItems = allStageItems.filter(
                (it) => it.status === "approved" || it.status === "delivered"
              );

              if (allStageItems.length === 0 && !showPlanSkeleton) return null;

              return (
                <div className="bento-card p-5 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />
                        <span>Release Rollout Deliverables &amp; Studio Add-Ons</span>
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)]">
                        Plan-included deliverables are pre-staged by rollout phase. Missing inputs or pending approvals are shown clearly below.
                      </p>
                    </div>

                    {completedStageItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowCompletedStageItems((v) => !v)}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                      >
                        {showCompletedStageItems
                          ? "Hide Completed"
                          : `Completed (${completedStageItems.length})`}
                      </button>
                    )}
                  </div>

                  {showPlanSkeleton ? (
                    <DeliverablesGridSkeleton count={4} />
                  ) : (
                    <>
                      {activeStages.map((stageGroup) => (
                        <div key={stageGroup.id} className="space-y-2.5">
                          <div className="flex items-baseline justify-between gap-2 border-b border-[var(--bento-border)] pb-1.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-text)]">
                              {stageGroup.label}
                            </h4>
                            <span className="text-[11px] text-[var(--bento-subtle)]">
                              {stageGroup.subtitle}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
                            {stageGroup.items.map((item) => {
                              const badge = formatDeliverableStatus(item.status, {
                                unlocked: item.unlocked,
                                includedByTier: item.includedByTier,
                              });
                              const isLocked = !item.unlocked;
                              const isBusy = requestingKey === item.key;
                              const inStudioPipeline =
                                item.status === "in_production" ||
                                item.status === "requested" ||
                                item.status === "awaiting_review" ||
                                item.status === "revision_requested";

                              return (
                                <div
                                  key={item.key}
                                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 sm:gap-3 min-w-0"
                                >
                                  <div className="space-y-2 sm:space-y-2.5 min-w-0">
                                    <BundlePackThumbnail
                                      title={item.title}
                                      subtitle={item.format || item.offsetLabel}
                                      badgeText={stageGroup.label}
                                      countLabel={badge.label}
                                      compact
                                    />
                                    <div className="space-y-1">
                                      <div className="flex items-center justify-between gap-1.5">
                                        <span className="text-[9px] sm:text-[10px] font-mono text-[var(--bento-subtle)] truncate">
                                          {item.offsetLabel}
                                        </span>
                                        <span
                                          className={`rounded-md px-1.5 sm:px-2 py-0.5 text-[9px] font-mono font-bold border shrink-0 whitespace-nowrap ${badge.cls}`}
                                        >
                                          {badge.label}
                                        </span>
                                      </div>
                                      <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] line-clamp-2">
                                        {isLocked && item.lockReason
                                          ? item.lockReason
                                          : item.status === "awaiting_review"
                                          ? "Pending admin/artist final proof approval before release."
                                          : item.whyItMatters || item.rationale}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 pt-2 border-t border-[var(--bento-border)]">
                                    <span className="text-[10px] text-[var(--bento-subtle)] truncate">
                                      {item.includedByTier ? "Included in Plan" : item.entitlementNote}
                                    </span>

                                    {inStudioPipeline ? (
                                      <button
                                        type="button"
                                        onClick={() => onNavigateSection?.("promotion-deliverables")}
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1.5 sm:py-1 text-[10px] font-bold text-[var(--accent-pill-text)] cursor-pointer shrink-0 whitespace-nowrap"
                                      >
                                        <span>
                                          {item.status === "awaiting_review"
                                            ? "Review Proof"
                                            : "Open in Vault"}
                                        </span>
                                        <ArrowRight className="w-3 h-3" />
                                      </button>
                                    ) : isLocked ? (
                                      <button
                                        type="button"
                                        onClick={() => coverInputRef.current?.click()}
                                        className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 sm:py-1 text-[10px] font-bold text-amber-300 cursor-pointer shrink-0 whitespace-nowrap"
                                      >
                                        Upload Cover
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => void handleRequestDeliverable(item)}
                                        disabled={isBusy}
                                        className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 sm:py-1 text-[10px] font-bold border bg-[var(--bento-card)] hover:bg-[var(--accent-light)] border-[var(--bento-border)] hover:border-[var(--accent-border)] text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                                      >
                                        {isBusy
                                          ? "Preparing..."
                                          : item.includedByTier
                                          ? "Open Brief"
                                          : "Commission Asset"}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      {showCompletedStageItems && completedStageItems.length > 0 && (
                        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-2.5">
                          <p className="text-xs font-bold text-[var(--bento-text)]">
                            Approved / Final Deliverables ({completedStageItems.length})
                          </p>
                          <div className="divide-y divide-[var(--bento-border)]">
                            {completedStageItems.map((item) => (
                              <div
                                key={item.key}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[var(--bento-text)] truncate">
                                    {item.title}
                                  </p>
                                  <p className="text-[10px] font-mono text-[var(--bento-subtle)]">
                                    {item.stageLabel} · {item.format}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onNavigateSection?.("promotion-deliverables")}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent-pill-text)] cursor-pointer shrink-0"
                                >
                                  <span>Open in Vault</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* New Release Modal */}
      {isNewReleaseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register New Release"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <form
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
              </div>
              <button
                type="button"
                onClick={() => setIsNewReleaseModalOpen(false)}
                className="text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Release Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Midnight Signal"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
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
              <div>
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
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[var(--bento-text)]">
                    Cover Artwork {newCoverMode === "request" ? "(Studio Request)" : "*"}
                  </label>
                  <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-0.5">
                    {(
                      [
                        { id: "upload", label: "Upload Cover" },
                        {
                          id: "dropped",
                          label: `Dropped Art${availableDroppedCovers.length ? ` (${availableDroppedCovers.length})` : ""}`,
                        },
                        { id: "request", label: "Request Studio Cover" },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setNewCoverMode(mode.id);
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
                          className="w-12 h-12 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                        />
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => {
                          setNewCoverFile(e.target.files?.[0] || null);
                          setNewReleaseValidationError(null);
                        }}
                        className="block w-full text-[11px] text-[var(--bento-muted)]"
                      />
                    </div>
                  </div>
                )}

                {newCoverMode === "dropped" && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Select available music cover art dropped from Artwork Studio. Promo graphics and non-cover visuals are filtered out.
                    </p>
                    {loadingDroppedCovers ? (
                      <p className="text-[11px] text-[var(--bento-subtle)] py-2">
                        Loading dropped music cover art...
                      </p>
                    ) : availableDroppedCovers.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-4 text-center space-y-2">
                        <ImageIcon className="w-6 h-6 mx-auto text-[var(--bento-subtle)] opacity-80" />
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          No unused music cover art has been dropped to your workspace yet.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setNewCoverMode("upload")}
                            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer"
                          >
                            Upload File Instead
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewCoverMode("request")}
                            className="rounded-lg bg-theme-accent px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Request Cover Art
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-52 overflow-y-auto pr-0.5">
                        {availableDroppedCovers.map((cov) => {
                          const selected = selectedDroppedCoverId === cov.id;
                          return (
                            <button
                              key={cov.id}
                              type="button"
                              onClick={() => {
                                setSelectedDroppedCoverId(selected ? null : cov.id);
                                setNewReleaseValidationError(null);
                              }}
                              className={`text-left rounded-xl border p-1.5 space-y-1.5 transition-all cursor-pointer ${
                                selected
                                  ? "border-[var(--accent-color)] bg-[var(--accent-light)] ring-1 ring-[var(--accent-color)]"
                                  : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)]"
                              }`}
                            >
                              <div className="relative aspect-square rounded-lg overflow-hidden bg-[#1D1D24]">
                                <img
                                  src={cov.url}
                                  alt={cov.name}
                                  className="w-full h-full object-cover"
                                />
                                {selected && (
                                  <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-theme-accent text-white flex items-center justify-center shadow">
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-bold text-[var(--bento-text)] truncate">
                                {cov.name}
                              </p>
                              <p className="text-[10px] font-mono text-[var(--bento-subtle)]">
                                {cov.dimensions}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {newCoverMode === "request" && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 flex items-start gap-2.5">
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <div className="space-y-0.5 text-[11px]">
                        <p className="font-bold text-amber-200">
                          Release will pause and wait for your cover to drop
                        </p>
                        <p className="text-amber-100/80 leading-relaxed">
                          We will save your release details, attach any audio you add below, and queue a Cover Artwork brief for Artwork Studio. Rollout campaigns begin automatically once your cover drops.
                        </p>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[var(--bento-muted)] mb-1">
                        Cover Visual Direction Notes (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={newCoverRequestNotes}
                        onChange={(e) => setNewCoverRequestNotes(e.target.value)}
                        placeholder="Describe colors, typography mood, portrait vs illustration, or leave blank to pull from your Song Story & Artist DNA..."
                        className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-2.5 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[var(--bento-text)]">
                    Master Audio Track(s){newCoverMode === "request" ? " (Optional while waiting)" : " *"}
                  </label>
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                    WAV / MP3 / FLAC
                  </span>
                </div>
                <input
                  type="file"
                  multiple
                  accept=".mp3,.wav,.flac,.m4a,.aac"
                  onChange={(e) => {
                    setNewAudioFiles(Array.from(e.target.files || []));
                    setNewReleaseValidationError(null);
                  }}
                  className="block w-full text-[11px] text-[var(--bento-muted)]"
                />
                {newAudioFiles.length > 0 && (
                  <p className="text-[10px] font-mono text-emerald-400">
                    {newAudioFiles.length} track{newAudioFiles.length > 1 ? "s" : ""} selected
                  </p>
                )}
              </div>
            </div>

            {newReleaseValidationError && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                {newReleaseValidationError}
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleCreateRelease(undefined, true)}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
              >
                Save as Draft
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewReleaseModalOpen(false)}
                  className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-theme-accent rounded-xl px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting
                    ? "Creating..."
                    : newCoverMode === "request"
                    ? "Create Release & Request Cover"
                    : "Create & Launch Release"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
