import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { buildQrSvgString } from "../../utils/qrSvg";
import {
  Music,
  Plus,
  Calendar,
  Layers,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  AlertCircle,
  Download,
  Disc3,
  Search,
  Lock,
  PauseCircle,
  RefreshCw,
  ShieldCheck,
  MessageSquare,
  Upload,
  Trash2,
  Play,
  FileAudio,
  ArrowUp,
  ArrowDown,
  Globe,
  Copy,
  QrCode,
  FileText,
  Archive,
  Image as ImageIcon,
  Edit3,
  ExternalLink,
  Megaphone,
  TrendingUp,
  Target,
  Save,
} from "lucide-react";
import {
  ArtistGrowthIntelligence,
  ArtistReleasePlan,
  CanonicalRolloutStage,
  ContentItem,
  Milestone,
  Release,
  ReleaseDeliverableStatus,
  ReleaseDistributionReadinessReport,
  ReleaseTrack,
  WorkspaceGoal,
} from "../../types";
import {
  DeliverablesGridSkeleton,
  ReleasesListGridSkeleton,
  useDelayedLoading,
} from "../skeletons/ModuleSkeletons";
import { ReleaseGrowthPlanPanel } from "./ReleaseGrowthPlanPanel";
import { ReleaseDestinationsPanel } from "./ReleaseDestinationsPanel";
import { ReleaseDistributionReadinessPanel } from "./ReleaseDistributionReadinessPanel";
import { ReleaseCampaignKitPanel } from "./ReleaseCampaignKitPanel";
import type { PromotionDeliverableItem } from "./PromotionDeliverablesView";

type DetailTab = "overview" | "creative" | "promotion" | "links" | "results";
type ReleaseStatusFilter = "all" | "draft" | "upcoming" | "active" | "released" | "archived";

const STAGE_META: { id: CanonicalRolloutStage; label: string; subtitle: string }[] = [
  { id: "foundation", label: "Foundation", subtitle: "Artwork, messaging, creative setup" },
  { id: "pre_release", label: "Pre-release", subtitle: "Announcements, teasers, pre-saves" },
  { id: "release_day", label: "Release Day", subtitle: "Launch visuals, vertical clips, link assets" },
  { id: "post_release", label: "Post-release", subtitle: "Lyric moments, performance snippets, stories" },
];

function getLifecycleInfo(release: Release): {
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
  if (release.status === "in_production" || release.status === "ready") {
    return {
      filterKey: "active",
      label: release.status === "ready" ? "Ready" : "Active",
      cls: "bg-sky-500/15 text-sky-400 border-sky-500/30",
    };
  }
  if (release.status === "postponed" || release.status === "draft") {
    return {
      filterKey: "draft",
      label: release.status === "postponed" ? "Postponed" : "Draft",
      cls: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    };
  }
  const hasCoreMedia = Boolean(
    release.coverUrl ||
      release.coverAssetId ||
      (release.tracks && release.tracks.length > 0) ||
      release.masterAudioAssetId
  );
  if (release.releaseDate && hasCoreMedia) {
    return {
      filterKey: "upcoming",
      label: "Upcoming",
      cls: "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)]",
    };
  }
  return {
    filterKey: "draft",
    label: "Draft",
    cls: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]",
  };
}

function getReleaseReadinessProgress(release: Release): {
  completed: number;
  total: number;
  pct: number;
  criteria: Array<{ label: string; complete: boolean }>;
} {
  const criteria = [
    { label: "Release date", complete: Boolean(release.releaseDate) },
    { label: "Cover artwork", complete: Boolean(release.coverUrl || release.coverAssetId) },
    {
      label: "Master audio",
      complete: Boolean((release.tracks && release.tracks.length > 0) || release.masterAudioAssetId || release.audioAssetId),
    },
    {
      label: "Streaming links",
      complete: Object.values(release.smartLinks || {}).some((v) => Boolean(v)),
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
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="w-full h-full flex items-center justify-center bg-[#23232A] text-zinc-400"
        role="img"
        aria-label={`${alt} cover frame`}
      >
        {fallback || <Disc3 className="w-6 h-6" />}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[#23232A]">
      {!loaded && <div className="absolute inset-0 skeleton-shimmer motion-reduce:animate-none" />}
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
    releases: contextReleases,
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
    artistDNA?.genre?.trim() ||
    activeWorkspace?.genreOrNiche ||
    "";

  // Include archived releases for full release catalog browsing
  const [allWorkspaceReleases, setAllWorkspaceReleases] = useState<Release[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ReleaseStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Canonical list vs detail mode
  const [viewMode, setViewMode] = useState<"list" | "detail">(() =>
    workspaceNavIntent?.releaseId ? "detail" : "list"
  );
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(
    workspaceNavIntent?.releaseId || activeReleaseId || null
  );
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");

  // Consolidated Launch & Plan State
  const [releasePlan, setReleasePlan] = useState<ArtistReleasePlan | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const activeFetchSeqRef = useRef(0);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [promoDeliverables, setPromoDeliverables] = useState<PromotionDeliverableItem[]>([]);
  const [goals, setGoals] = useState<WorkspaceGoal[]>([]);
  const [intelligence, setIntelligence] = useState<ArtistGrowthIntelligence | null>(null);
  const [preflightReport, setPreflightReport] = useState<ReleaseDistributionReadinessReport | null>(
    null
  );
  const [spotlightStatus, setSpotlightStatus] = useState<{
    status: "none" | "draft" | "published";
    slug: string;
  } | null>(null);

  // Tasks & Promo Items creation
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDate, setNewTaskDate] = useState("");
  const [newPromoTitle, setNewPromoTitle] = useState("");
  const [newPromoDate, setNewPromoDate] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  const [seedingStarter, setSeedingStarter] = useState(false);
  const [draftingSpotlight, setDraftingSpotlight] = useState(false);
  const [requestingKey, setRequestingKey] = useState<string | null>(null);
  const [activeStageFilter, setActiveStageFilter] = useState<"all" | CanonicalRolloutStage>("all");

  // Career Goal & Outcomes
  const [selectedGoalId, setSelectedGoalId] = useState("");
  const [streamsEntered, setStreamsEntered] = useState("");
  const [preSavesEntered, setPreSavesEntered] = useState("");
  const [playlistAddsEntered, setPlaylistAddsEntered] = useState("");
  const [sharesEntered, setSharesEntered] = useState("");
  const [outcomeNotes, setOutcomeNotes] = useState("");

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
  const [editReleaseType, setEditReleaseType] = useState("Single");
  const [editSongStory, setEditSongStory] = useState("");
  const [editCreativeNotes, setEditCreativeNotes] = useState("");

  // Cover upload, Request Artwork & Proof review states
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverWarnings, setCoverWarnings] = useState<string[]>([]);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [showCoverRequestDrawer, setShowCoverRequestDrawer] = useState(false);
  const [coverRequestNotes, setCoverRequestNotes] = useState("");
  const [coverRequestBusy, setCoverRequestBusy] = useState(false);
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
  const [replacingTrackId, setReplacingTrackId] = useState<string | null>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingTrackTitle, setEditingTrackTitle] = useState("");
  const [confirmRemoveTrackId, setConfirmRemoveTrackId] = useState<string | null>(null);
  const [trackBusy, setTrackBusy] = useState(false);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTrackInputRef = useRef<HTMLInputElement | null>(null);

  // Smart Links, Public Page & QR state
  const [smartAudiomack, setSmartAudiomack] = useState("");
  const [smartBoomplay, setSmartBoomplay] = useState("");
  const [smartPresave, setSmartPresave] = useState("");
  const [releasePublicEnabled, setReleasePublicEnabled] = useState(false);
  const [releasePublicSlug, setReleasePublicSlug] = useState("");
  const [linksSaving, setLinksSaving] = useState(false);

  const [catalogProducts, setCatalogProducts] = useState<
    Array<{
      id: string;
      title: string;
      category: string;
      deliverableFormat: string;
      tierAccess: "free" | "pro";
      estimatedTurnaround: string;
      description: string;
      published: boolean;
      recommendedStage: string;
      requestType: string;
      serviceName: string;
      eligibleForPlan: boolean;
    }>
  >([]);
  const [releaseDocTemplates, setReleaseDocTemplates] = useState<
    Array<{
      id: string;
      name: string;
      description: string;
      category: string;
      scope?: string;
      accessTier?: string;
    }>
  >([]);
  const [releaseDocRequests, setReleaseDocRequests] = useState<
    Array<{ id: string; templateId: string; status: string; releaseId?: string }>
  >([]);
  const [commissioningProdId, setCommissioningProdId] = useState<string | null>(null);
  const [requestingDocTplId, setRequestingDocTplId] = useState<string | null>(null);

  // New Release Modal State (pre-filled from Artist DNA)
  const [isNewReleaseModalOpen, setIsNewReleaseModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newArtist, setNewArtist] = useState(dnaArtistName);
  const [newReleaseType, setNewReleaseType] = useState("Single");
  const [newReleaseDate, setNewReleaseDate] = useState("");
  const [newGenre, setNewGenre] = useState(dnaGenre);
  const [newFeaturedArtists, setNewFeaturedArtists] = useState("");
  const [newProducer, setNewProducer] = useState("");
  const [newSongwriter, setNewSongwriter] = useState("");
  const [newLyrics, setNewLyrics] = useState("");
  const [newSongStory, setNewSongStory] = useState("");
  const [newCreativeNotes, setNewCreativeNotes] = useState("");
  const [newCoverFile, setNewCoverFile] = useState<File | null>(null);
  const [newCoverPreviewUrl, setNewCoverPreviewUrl] = useState<string | null>(null);
  const [newAudioFiles, setNewAudioFiles] = useState<File[]>([]);
  const [newReleaseValidationError, setNewReleaseValidationError] = useState<string | null>(null);
  const [newAutoSeedStarterWorkflow, setNewAutoSeedStarterWorkflow] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      setNewReleaseValidationError(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsNewReleaseModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isNewReleaseModalOpen, dnaArtistName, dnaGenre]);

  // Merge context updates with full workspace release list (including archived)
  const mergedReleases = useMemo(() => {
    const map = new Map<string, Release>();
    for (const rel of allWorkspaceReleases) map.set(rel.id, rel);
    for (const rel of contextReleases) map.set(rel.id, rel);
    return Array.from(map.values()).sort((a, b) =>
      String(b.updatedAt || b.releaseDate || "").localeCompare(String(a.updatedAt || a.releaseDate || ""))
    );
  }, [allWorkspaceReleases, contextReleases]);

  const filteredReleases = useMemo(() => {
    return mergedReleases.filter((r) => {
      const lifecycle = getLifecycleInfo(r);
      if (statusFilter !== "all" && lifecycle.filterKey !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !r.title.toLowerCase().includes(q) &&
          !(r.artistName || "").toLowerCase().includes(q) &&
          !(r.genre || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [mergedReleases, statusFilter, searchQuery]);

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
    if (workspaceNavIntent.releaseTab) {
      const mappedTab = workspaceNavIntent.releaseTab;
      if (mappedTab === "creative") setDetailTab("creative");
      else if (mappedTab === "content") setDetailTab("promotion");
      else if (mappedTab === "links" || mappedTab === "readiness") setDetailTab("links");
      else if (mappedTab === "results") setDetailTab("results");
      else setDetailTab("overview");
    }
  }, [workspaceNavIntent?.releaseId, workspaceNavIntent?.releaseTab, workspaceNavIntent?.openCreateRelease, workspaceNavIntent?.ts, setActiveReleaseId]);

  const openReleaseDetail = (release: Release, tab: DetailTab = "overview") => {
    setSelectedReleaseId(release.id);
    setActiveReleaseId(release.id);
    setDetailTab(tab);
    setViewMode("detail");
  };

  const loadReleaseWorkspaceData = useCallback(async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id || viewMode !== "detail") {
      return;
    }
    const fetchSeq = ++activeFetchSeqRef.current;
    setIsLoadingPlan(true);
    try {
      const [planRes, milestoneRes, contentRes, goalsRes, intelRes, spotlightRes, readinessRes, promoRes, catRes, docRes] =
        await Promise.all([
          api.releases.getPlan(activeWorkspace.id, selectedRelease.id).catch(() => null),
          api.milestones.list(activeWorkspace.id, undefined, selectedRelease.id).catch(() => ({ milestones: [] })),
          api.contentItems.list(activeWorkspace.id).catch(() => ({ contentItems: [] })),
          api.goals.list(activeWorkspace.id).catch(() => ({ goals: [] })),
          api.growth.getIntelligence(activeWorkspace.id).catch(() => null),
          api.releases.getEditorialDraftStatus(activeWorkspace.id, selectedRelease.id).catch(() => null),
          api.releases.getDistributionReadiness(activeWorkspace.id, selectedRelease.id).catch(() => null),
          api.promotionDeliverables.list(activeWorkspace.id, selectedRelease.id).catch(() => ({ items: [] })),
          api.creativeCatalog.get(activeWorkspace.id).catch(() => null),
          api.documentStudio.getWorkspaceCatalog(activeWorkspace.id).catch(() => null),
        ]);
      if (activeFetchSeqRef.current !== fetchSeq) return;
      setReleasePlan(planRes?.plan || null);
      setMilestones((milestoneRes.milestones || []).filter((item) => item.releaseId === selectedRelease.id));
      setContentItems(
        (contentRes.contentItems || []).filter((item) => item.releaseId === selectedRelease.id)
      );
      setGoals(goalsRes.goals || []);
      setIntelligence(intelRes?.intelligence || null);
      setPreflightReport(readinessRes?.report || null);
      setPromoDeliverables((promoRes?.items || []) as PromotionDeliverableItem[]);
      if (catRes) {
        setCatalogProducts((catRes.products || []).filter((p) => p.published !== false));
      }
      if (docRes) {
        setReleaseDocTemplates(
          (docRes.templates || []).filter((t: any) => t.scope === "release_specific")
        );
        setReleaseDocRequests(docRes.requests || []);
      }
      if (spotlightRes) {
        setSpotlightStatus({
          status: spotlightRes.status ?? "none",
          slug: spotlightRes.slug,
        });
      } else {
        setSpotlightStatus(null);
      }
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
    setShowCoverRequestDrawer(false);
    setAudioError(null);
    setCoverError(null);
    setPlayingTrackId(null);
    setAudioStreamUrl(null);
    setConfirmRemoveTrackId(null);
    setEditingTrackId(null);
    setAudioUploadProgress(0);
  }, [loadReleaseWorkspaceData]);

  useEffect(() => {
    if (!selectedRelease) return;
    setNewTaskDate(selectedRelease.releaseDate || "");
    setNewPromoDate(selectedRelease.releaseDate || "");
    setSelectedGoalId(selectedRelease.growthPlan?.careerGoalId || "");
    setStreamsEntered(
      selectedRelease.growthPlan?.actualReachSummary?.streamsEntered !== undefined
        ? String(selectedRelease.growthPlan.actualReachSummary.streamsEntered)
        : ""
    );
    setPreSavesEntered(
      selectedRelease.growthPlan?.actualReachSummary?.preSavesEntered !== undefined
        ? String(selectedRelease.growthPlan.actualReachSummary.preSavesEntered)
        : ""
    );
    setPlaylistAddsEntered(
      selectedRelease.growthPlan?.actualReachSummary?.playlistAddsEntered !== undefined
        ? String(selectedRelease.growthPlan.actualReachSummary.playlistAddsEntered)
        : ""
    );
    setSharesEntered(
      selectedRelease.growthPlan?.actualReachSummary?.sharesEntered !== undefined
        ? String(selectedRelease.growthPlan.actualReachSummary.sharesEntered)
        : ""
    );
    setOutcomeNotes(selectedRelease.growthPlan?.actualOutcomeNotes || "");

    const sl = selectedRelease.smartLinks || {};
    setSmartAudiomack(sl.audiomack || "");
    setSmartBoomplay(sl.boomplay || "");
    setSmartPresave(sl.presave || selectedRelease.preSaveLink || "");
    setReleasePublicEnabled(Boolean(selectedRelease.publicEnabled));
    setReleasePublicSlug(selectedRelease.publicSlug || "");
    setCoverWarnings(selectedRelease.coverMetadata?.warnings || []);
  }, [selectedRelease]);

  const releaseConnection = useMemo(() => {
    if (!intelligence || !selectedRelease) return null;
    return intelligence.releaseConnections.find((rc) => rc.releaseId === selectedRelease.id) || null;
  }, [intelligence, selectedRelease]);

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
      setReplacingTrackId(null);
      if (audioFileInputRef.current) audioFileInputRef.current.value = "";
      if (replaceTrackInputRef.current) replaceTrackInputRef.current.value = "";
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

  const handleRenameTrack = async (trackId: string) => {
    if (!activeWorkspace?.id || !selectedRelease?.id || !editingTrackTitle.trim()) return;
    setTrackBusy(true);
    try {
      await api.releases.updateTrack(activeWorkspace.id, selectedRelease.id, trackId, {
        title: editingTrackTitle.trim(),
      });
      setEditingTrackId(null);
      await refreshWorkspace();
      onNotify("Track title updated.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to update track title", "error");
    } finally {
      setTrackBusy(false);
    }
  };

  const handleMoveTrack = async (index: number, direction: -1 | 1) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    const next = [...releaseTracks];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setTrackBusy(true);
    try {
      await api.releases.reorderTracks(
        activeWorkspace.id,
        selectedRelease.id,
        next.map((t) => t.id)
      );
      await refreshWorkspace();
      onNotify("Track order saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to reorder tracks", "error");
    } finally {
      setTrackBusy(false);
    }
  };

  const handleConfirmRemoveTrack = async (trackId: string) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setTrackBusy(true);
    try {
      await api.releases.removeTrack(activeWorkspace.id, selectedRelease.id, trackId);
      if (playingTrackId === trackId) {
        setPlayingTrackId(null);
        setAudioStreamUrl(null);
      }
      setConfirmRemoveTrackId(null);
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
      onNotify("Track removed from release.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Failed to remove track", "error");
    } finally {
      setTrackBusy(false);
    }
  };

  // --- Cover Artwork Upload & Single-CTA Studio Commissioning ---
  const handleCoverUpload = async (file: File) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setCoverError(null);
    setCoverUploading(true);
    try {
      const res = await api.releases.uploadCover(activeWorkspace.id, selectedRelease.id, file);
      setCoverWarnings(res.inspection?.warnings || []);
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

  const handleRequestCoverArtwork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease) return;
    setCoverRequestBusy(true);
    try {
      const linkedAudioId = releaseTracks[0]?.audioAssetId || selectedRelease.masterAudioAssetId;
      await submitStudioRequest({
        title: `Cover Artwork: ${selectedRelease.title}`,
        serviceName: "Release Cover Artwork",
        requestType: "cover_artwork",
        releaseId: selectedRelease.id,
        releaseAssetKey: "cover_artwork",
        ...(linkedAudioId ? { sourceAudioAssetId: linkedAudioId } : {}),
        deadline: selectedRelease.releaseDate,
        briefDetails: [
          `Release: "${selectedRelease.title}" (${selectedRelease.releaseType || "Single"}) by ${selectedRelease.artistName}`,
          selectedRelease.genre ? `Genre: ${selectedRelease.genre}` : "",
          selectedRelease.songStory ? `Story/Mood: ${selectedRelease.songStory}` : "",
          coverRequestNotes.trim() ? `Artist Notes: ${coverRequestNotes.trim()}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        priority: "high",
        metadata: {
          releaseId: selectedRelease.id,
          releaseTitle: selectedRelease.title,
          releaseAssetKey: "cover_artwork",
          ...(linkedAudioId ? { sourceAudioAssetId: linkedAudioId } : {}),
        },
      } as any);
      setShowCoverRequestDrawer(false);
      setCoverRequestNotes("");
      onNotify(`Cover artwork request sent for "${selectedRelease.title}".`, "success");
      await refreshWorkspace();
      await loadReleaseWorkspaceData();
    } catch (err: any) {
      onNotify(err?.message || "Unable to request cover artwork", "error");
    } finally {
      setCoverRequestBusy(false);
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

  const handleDownloadApprovedCover = () => {
    if (!activeCoverUrl || !selectedRelease) return;
    const a = document.createElement("a");
    a.href = activeCoverUrl;
    a.download = `${selectedRelease.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-cover`;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify("Downloading approved cover artwork.", "success");
  };

  // --- Deliverable Commissioning (non-cover items) ---
  const handleRequestDeliverable = async (item: ArtistReleasePlan["deliverables"][number]) => {
    if (!selectedRelease) return;
    if (item.isCoverMilestone) {
      setDetailTab("creative");
      setShowCoverRequestDrawer(true);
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

  // --- Timeline & Promo Helpers ---
  const addTask = async () => {
    if (!activeWorkspace?.id || !selectedRelease || !newTaskTitle.trim()) return;
    setSavingTask(true);
    try {
      await api.milestones.create(activeWorkspace.id, {
        title: newTaskTitle.trim(),
        targetDate: newTaskDate,
        releaseId: selectedRelease.id,
        goalId: releaseConnection?.linkedGoal?.id || selectedGoalId || undefined,
        status: "pending",
        completed: false,
      });
      setNewTaskTitle("");
      await loadReleaseWorkspaceData();
      await refreshWorkspace();
      onNotify("Release task added.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to add release task", "error");
    } finally {
      setSavingTask(false);
    }
  };

  const toggleTask = async (item: Milestone) => {
    if (!activeWorkspace?.id) return;
    setSavingTask(true);
    try {
      await api.milestones.update(activeWorkspace.id, item.id, {
        completed: !item.completed,
        status: item.completed ? "pending" : "achieved",
      });
      await loadReleaseWorkspaceData();
      await refreshWorkspace();
    } catch (err: any) {
      onNotify(err?.message || "Unable to update task", "error");
    } finally {
      setSavingTask(false);
    }
  };

  const handleSyncStarterWorkflow = async () => {
    if (!activeWorkspace?.id || !selectedRelease) return;
    setSeedingStarter(true);
    try {
      const res = await api.releases.syncStarterWorkflow(activeWorkspace.id, selectedRelease.id, {
        includeMilestones: true,
        includeContent: true,
      });
      const mc = res.createdMilestones?.length || 0;
      const cc = res.createdContentItems?.length || 0;
      await loadReleaseWorkspaceData();
      await refreshWorkspace();
      onNotify(
        mc === 0 && cc === 0
          ? "Starter rollout timeline is already set up for this release."
          : `Added ${mc} rollout task${mc === 1 ? "" : "s"} and ${cc} promo draft${cc === 1 ? "" : "s"}.`,
        mc === 0 && cc === 0 ? "info" : "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to seed starter release tasks", "error");
    } finally {
      setSeedingStarter(false);
    }
  };

  const addPromoItem = async () => {
    if (!activeWorkspace?.id || !selectedRelease || !newPromoTitle.trim()) return;
    setSavingTask(true);
    try {
      await api.contentItems.create(activeWorkspace.id, {
        title: newPromoTitle.trim(),
        platform: "instagram",
        contentType: "Announcement",
        scheduledDate: newPromoDate,
        status: "idea",
        priority: "MEDIUM",
        releaseId: selectedRelease.id,
        releaseTitle: selectedRelease.title,
      });
      setNewPromoTitle("");
      await loadReleaseWorkspaceData();
      await refreshWorkspace();
      onNotify("Promotional note saved for this release.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to save promotional note", "error");
    } finally {
      setSavingTask(false);
    }
  };

  const handleSaveEditorialSpotlightDraft = async () => {
    if (!activeWorkspace?.id || !selectedRelease) return;
    setDraftingSpotlight(true);
    try {
      const res = await api.releases.createEditorialDraft(activeWorkspace.id, selectedRelease.id);
      await loadReleaseWorkspaceData();
      onNotify(res.message || "KH / CULTURE editorial draft saved for review.", "success");
    } catch (err: any) {
      onNotify(
        err?.message || "Add cover artwork or song story first to prepare an editorial draft.",
        "error"
      );
    } finally {
      setDraftingSpotlight(false);
    }
  };

  const saveLinkedCareerGoal = async (nextGoalId: string) => {
    if (!activeWorkspace?.id || !selectedRelease) return;
    setSelectedGoalId(nextGoalId);
    setSavingTask(true);
    try {
      await api.releases.saveGrowthPlan(activeWorkspace.id, selectedRelease.id, {
        careerGoalId: nextGoalId || undefined,
      });
      await loadReleaseWorkspaceData();
      await refreshWorkspace();
      onNotify(
        nextGoalId ? "Release connected to career objective." : "Career objective link cleared.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to link career objective", "error");
    } finally {
      setSavingTask(false);
    }
  };

  const saveRecordedOutcomes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !selectedRelease) return;
    setSavingTask(true);
    try {
      const toOptNum = (v: string) => (v.trim() === "" ? undefined : Math.max(0, Number(v)));
      await api.releases.saveGrowthPlan(activeWorkspace.id, selectedRelease.id, {
        careerGoalId: selectedGoalId || undefined,
        actualOutcomeNotes: outcomeNotes.trim(),
        actualReachSummary: {
          streamsEntered: toOptNum(streamsEntered),
          preSavesEntered: toOptNum(preSavesEntered),
          playlistAddsEntered: toOptNum(playlistAddsEntered),
          sharesEntered: toOptNum(sharesEntered),
          entrySource: "artist_entered",
          updatedAt: new Date().toISOString(),
        },
      });
      await loadReleaseWorkspaceData();
      await refreshWorkspace();
      onNotify("Release outcomes saved (artist-entered).", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to save release outcomes", "error");
    } finally {
      setSavingTask(false);
    }
  };

  const handleSaveSmartLinksAndPublic = async () => {
    if (!selectedRelease) return;
    setLinksSaving(true);
    try {
      await updateRelease(selectedRelease.id, {
        smartLinks: {
          ...(selectedRelease.smartLinks || {}),
          audiomack: smartAudiomack.trim() || undefined,
          boomplay: smartBoomplay.trim() || undefined,
          presave: smartPresave.trim() || undefined,
        },
        publicEnabled: releasePublicEnabled,
        publicSlug: releasePublicSlug.trim() || undefined,
      } as any);
      await loadReleaseWorkspaceData();
      onNotify("Smart links and public release settings saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save links and public page settings", "error");
    } finally {
      setLinksSaving(false);
    }
  };

  // --- New Release Handler (Launch requires Cover + Master Audio; Draft saves freely) ---
  const handleCreateRelease = async (e?: React.FormEvent, asDraft = false) => {
    e?.preventDefault();
    setNewReleaseValidationError(null);
    if (!newTitle.trim()) {
      setNewReleaseValidationError("Please enter a release title.");
      onNotify("Please enter a release title", "error");
      return;
    }

    if (!asDraft) {
      const missing: string[] = [];
      if (!newCoverFile) missing.push("Cover Artwork (PNG, JPEG, or WEBP)");
      if (newAudioFiles.length === 0) missing.push("at least one Master Audio track");
      if (missing.length > 0) {
        const msg = `To launch this release, please attach ${missing.join(" and ")}. You can also save as a draft below.`;
        setNewReleaseValidationError(msg);
        onNotify(msg, "error");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const targetDate =
        newReleaseDate || new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
      const created = await createRelease({
        title: newTitle.trim(),
        artistName: newArtist.trim() || dnaArtistName || "Artist",
        releaseType: newReleaseType,
        releaseDate: targetDate,
        genre: newGenre.trim() || dnaGenre || "Alternative",
        status: "planning",
        coverStatus: "not_requested",
        featuredArtists: newFeaturedArtists
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        producer: newProducer.trim(),
        songwriter: newSongwriter.trim(),
        songStory: newSongStory.trim(),
        creativeNotes: newCreativeNotes.trim(),
        lyrics: { fullText: newLyrics.trim() },
        assetKitStatus: {},
        autoSeedStarterWorkflow: newAutoSeedStarterWorkflow,
      } as any);

      let coverUploaded = false;
      let uploadedTracks = 0;

      if (created?.id && activeWorkspace?.id) {
        if (newCoverFile) {
          await api.releases.uploadCover(activeWorkspace.id, created.id, newCoverFile);
          coverUploaded = true;
        }
        for (const f of newAudioFiles) {
          await api.releases.uploadTrack(activeWorkspace.id, created.id, f, {
            trackTitle: f.name.replace(/\.[^/.]+$/, ""),
          });
          uploadedTracks++;
        }
        if (!asDraft && coverUploaded && uploadedTracks > 0) {
          await updateRelease(created.id, {
            status: "in_production",
            requireCoreAssets: true,
          } as any);
        }
        await refreshWorkspace();
      }

      onNotify(
        asDraft
          ? `Draft "${newTitle.trim()}" saved.`
          : `Release "${newTitle.trim()}" created with Cover Artwork and ${uploadedTracks} Master Track${uploadedTracks > 1 ? "s" : ""}.`,
        "success"
      );

      setIsNewReleaseModalOpen(false);
      setNewTitle("");
      setNewArtist(dnaArtistName);
      setNewGenre(dnaGenre);
      setNewFeaturedArtists("");
      setNewProducer("");
      setNewSongwriter("");
      setNewLyrics("");
      setNewSongStory("");
      setNewCreativeNotes("");
      setNewCoverFile(null);
      setNewAudioFiles([]);
      setNewReleaseValidationError(null);
      setNewAutoSeedStarterWorkflow(true);
      await loadAllReleases();
      if (created?.id) {
        setSelectedReleaseId(created.id);
        setActiveReleaseId(created.id);
        setViewMode("detail");
        setDetailTab("overview");
      }
    } catch (err: any) {
      const msg = err?.message || "Failed to create release";
      setNewReleaseValidationError(msg);
      onNotify(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCommissionCatalogProduct = async (prod: (typeof catalogProducts)[number]) => {
    if (!selectedRelease) return;
    if (!prod.eligibleForPlan && prod.tierAccess === "pro") {
      onNavigateSection?.("membership");
      return;
    }
    setCommissioningProdId(prod.id);
    try {
      const linkedAudioId = releaseTracks[0]?.audioAssetId || selectedRelease.masterAudioAssetId;
      await submitStudioRequest({
        title: `${prod.title}: ${selectedRelease.title}`,
        serviceName: prod.serviceName || prod.title,
        requestType: prod.requestType || "promo_deliverable",
        releaseId: selectedRelease.id,
        ...(linkedAudioId ? { sourceAudioAssetId: linkedAudioId } : {}),
        deadline: selectedRelease.releaseDate,
        briefDetails: `${prod.description}\n\nRelease: "${selectedRelease.title}" (${selectedRelease.releaseType || "Single"}) by ${selectedRelease.artistName}\nFormat: ${prod.deliverableFormat}`,
        priority: "medium",
        metadata: {
          releaseId: selectedRelease.id,
          releaseTitle: selectedRelease.title,
          catalogProductId: prod.id,
        },
      } as any);
      onNotify(`Requested "${prod.title}" for "${selectedRelease.title}".`, "success");
      await loadReleaseWorkspaceData();
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit studio request", "error");
    } finally {
      setCommissioningProdId(null);
    }
  };

  const handleRequestReleaseDocument = async (tpl: (typeof releaseDocTemplates)[number]) => {
    if (!activeWorkspace?.id || !selectedRelease) return;
    setRequestingDocTplId(tpl.id);
    try {
      await api.documentStudio.createRequest(activeWorkspace.id, {
        templateId: tpl.id,
        releaseId: selectedRelease.id,
        requestDetails: `${tpl.name} for "${selectedRelease.title}" (${selectedRelease.releaseType || "Single"})`,
        requestedFields: {
          artistName: selectedRelease.artistName,
          releaseTitle: selectedRelease.title,
          releaseDate: selectedRelease.releaseDate || "",
          genre: selectedRelease.genre || "",
          ...(selectedRelease.isrc ? { isrc: selectedRelease.isrc } : {}),
        },
      });
      onNotify(`Requested ${tpl.name} for "${selectedRelease.title}".`, "success");
      await loadReleaseWorkspaceData();
    } catch (err: any) {
      onNotify(err?.message || `Unable to request ${tpl.name}`, "error");
    } finally {
      setRequestingDocTplId(null);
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
      await updateRelease(selectedRelease.id, {
        title: editTitle.trim(),
        genre: editGenre.trim() || selectedRelease.genre,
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

  const formatDeliverableStatus = (st: ReleaseDeliverableStatus) => {
    switch (st) {
      case "delivered":
        return { label: "Delivered", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" };
      case "approved":
        return { label: "Approved", cls: "bg-blue-500/15 text-blue-400 border-blue-500/30" };
      case "awaiting_review":
        return { label: "Awaiting Review", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" };
      case "revision_requested":
        return { label: "Revision Requested", cls: "bg-rose-500/15 text-rose-400 border-rose-500/30" };
      case "in_production":
        return { label: "In Production", cls: "bg-sky-500/15 text-sky-400 border-sky-500/30" };
      case "requested":
        return { label: "Requested", cls: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30" };
      default:
        return { label: "Available", cls: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]" };
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied.`, "success");
    } catch {
      onNotify(`Unable to copy ${label.toLowerCase()}.`, "error");
    }
  };

  const isPlanSwitching = Boolean(selectedRelease && releasePlan?.releaseId !== selectedRelease.id);
  const showDelayedPlanSkeleton = useDelayedLoading(isLoadingPlan && (!releasePlan || isPlanSwitching), 90);
  const showPlanSkeleton = (isLoadingPlan && isPlanSwitching) || showDelayedPlanSkeleton;
  const activeReleasePlan = isPlanSwitching ? null : releasePlan;

  const activeCoverUrl =
    activeReleasePlan?.coverMilestone?.coverUrl || selectedRelease?.coverUrl || "";
  const coverMilestoneStatus = activeReleasePlan?.coverMilestone?.status || "not_requested";
  const coverInActiveProduction =
    coverMilestoneStatus === "requested" || coverMilestoneStatus === "in_production";

  const selectedReadiness = selectedRelease
    ? getReleaseReadinessProgress(selectedRelease)
    : { completed: 0, total: 5, pct: 0, criteria: [] };

  const completedTasks = milestones.filter((item) => item.completed).length;
  const upcomingTasks = useMemo(
    () =>
      milestones
        .filter((item) => !item.completed)
        .sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || "")),
    [milestones]
  );

  const deliverablesByStage = useMemo(() => {
    const items = (activeReleasePlan?.deliverables || []).filter((d) => !d.isCoverMilestone);
    return STAGE_META.map((stage) => ({
      ...stage,
      items: items.filter((d) => (d.stage || "pre_release") === stage.id),
    })).filter((g) => activeStageFilter === "all" || g.id === activeStageFilter);
  }, [activeReleasePlan?.deliverables, activeStageFilter]);

  const resolvedReleaseSlug =
    releasePublicSlug.trim() ||
    (selectedRelease?.title || "release")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const publicShareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/r/${resolvedReleaseSlug}`
      : `/r/${resolvedReleaseSlug}`;
  const qrTargetUrl = releasePublicEnabled
    ? publicShareUrl
    : smartPresave ||
      selectedRelease?.smartLinks?.spotify ||
      selectedRelease?.smartLinks?.appleMusic ||
      publicShareUrl;
  const qrSvgString = useMemo(() => buildQrSvgString(qrTargetUrl, { size: 170 }), [qrTargetUrl]);
  const qrDataUri = useMemo(
    () => `data:image/svg+xml;utf8,${encodeURIComponent(qrSvgString)}`,
    [qrSvgString]
  );

  const pressSnippetText = selectedRelease
    ? `${selectedRelease.artistName} — "${selectedRelease.title}" (${
        selectedRelease.releaseType || "Single"
      } · ${selectedRelease.genre || "Independent"})\nRelease Date: ${
        selectedRelease.releaseDate || "TBA"
      }${selectedRelease.songStory ? `\n\nStory: ${selectedRelease.songStory}` : ""}${
        qrTargetUrl ? `\nListen / Pre-Save: ${qrTargetUrl}` : ""
      }`.trim()
    : "";

  const generatedHooks = useMemo(() => {
    if (!selectedRelease) return [];
    const genreLabel = selectedRelease.genre || "new music";
    return [
      `"${selectedRelease.title}" (${selectedRelease.releaseType || "Single"}) arrives ${
        selectedRelease.releaseDate || "soon"
      } — built straight from recent studio sessions.`,
      `Preview "${selectedRelease.title}": hear the ${genreLabel.toLowerCase()} core before release day.`,
      selectedRelease.songStory
        ? `Behind "${selectedRelease.title}": ${selectedRelease.songStory.slice(0, 110)}`
        : `Listen to "${selectedRelease.title}" across major platforms and follow upcoming updates.`,
    ];
  }, [selectedRelease]);

  const downloadQrSvg = () => {
    const blob = new Blob([qrSvgString], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${resolvedReleaseSlug || "release"}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const navigateOutcomeTarget = (targetSection: string) => {
    if (targetSection === "artwork" || targetSection === "creative") {
      setDetailTab("creative");
      return;
    }
    if (targetSection === "content" || targetSection === "promotion-deliverables") {
      setDetailTab("promotion");
      return;
    }
    if (targetSection === "playlists" || targetSection === "opportunities") {
      onNavigateSection?.("opportunities");
      return;
    }
    onNavigateSection?.(targetSection);
  };

  const activeGoalRecord =
    goals.find((g) => g.id === (selectedGoalId || releaseConnection?.linkedGoal?.id)) || null;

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
      <input
        ref={replaceTrackInputRef}
        type="file"
        accept=".mp3,.wav,.flac,.m4a,.aac,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/aac"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && replacingTrackId) {
            void handleTrackFilesUpload(e.target.files, replacingTrackId);
          }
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
                  Your canonical release dossiers—track artwork readiness, master audio, rollout progress, distribution links, and measured results in one place.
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

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${mergedReleases.length})` },
                    { id: "draft", label: "Draft" },
                    { id: "upcoming", label: "Upcoming" },
                    { id: "active", label: "Active" },
                    { id: "released", label: "Released" },
                    { id: "archived", label: "Archived" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                      statusFilter === f.id
                        ? "bg-theme-accent text-white"
                        : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--bento-subtle)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search release or artist..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] pl-8 pr-3 py-1.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredReleases.map((release) => {
                const lifecycle = getLifecycleInfo(release);
                const progress = getReleaseReadinessProgress(release);
                const tracksCount = Array.isArray(release.tracks)
                  ? release.tracks.length
                  : release.masterAudioAssetId || release.audioAssetId
                  ? 1
                  : 0;
                return (
                  <article
                    key={release.id}
                    className="group rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] transition-all overflow-hidden flex flex-col justify-between shadow-sm"
                  >
                    <div>
                      <div className="relative aspect-square w-full bg-[#23232A] border-b border-[var(--bento-border)] overflow-hidden">
                        <ProgressiveArtworkImage
                          src={release.coverUrl}
                          alt={release.title}
                          fallback={
                            <div className="flex flex-col items-center justify-center gap-2 p-6 text-center text-zinc-400">
                              <Disc3 className="w-10 h-10 opacity-75" />
                              <span className="font-mono text-[10px] uppercase tracking-widest">
                                Artwork Pending
                              </span>
                            </div>
                          }
                        />
                        <span
                          className={`absolute top-3 right-3 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold uppercase backdrop-blur-md ${lifecycle.cls}`}
                        >
                          {lifecycle.label}
                        </span>
                        <span className="absolute bottom-3 left-3 rounded-lg border border-white/15 bg-black/70 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-white">
                          {release.releaseType || "Single"}
                        </span>
                      </div>

                      <div className="p-5 space-y-3">
                        <div className="space-y-0.5">
                          <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)] truncate">
                            {release.title}
                          </h3>
                          <p className="text-xs font-medium text-[var(--bento-muted)] truncate">
                            {release.artistName}
                            {release.featuredArtists?.length
                              ? ` ft. ${release.featuredArtists.join(", ")}`
                              : ""}
                          </p>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[var(--bento-subtle)] font-mono">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{release.releaseDate || "Date TBA"}</span>
                          </span>
                          <span>
                            {tracksCount} track{tracksCount === 1 ? "" : "s"}
                          </span>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-[11px] tabular-nums">
                            <span className="font-semibold text-[var(--bento-muted)]">
                              Launch Readiness
                            </span>
                            <span className="font-mono font-bold text-[var(--bento-text)]">
                              {progress.pct}% ({progress.completed}/{progress.total})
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

                    <div className="px-5 pb-5">
                      <button
                        type="button"
                        onClick={() => openReleaseDetail(release, "overview")}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <span>Open Release</span>
                        <ArrowRight className="w-3.5 h-3.5" />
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
          {/* Top Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Releases</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {selectedRelease.publicEnabled && (
                <button
                  type="button"
                  onClick={() => void copyText(publicShareUrl, "Public release link")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Share Link</span>
                </button>
              )}
              {selectedRelease.status !== "cancelled" && !selectedRelease.archived && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditTitle(selectedRelease.title || "");
                      setEditGenre(selectedRelease.genre || "");
                      setEditReleaseType(selectedRelease.releaseType || "Single");
                      setEditSongStory(selectedRelease.songStory || "");
                      setEditCreativeNotes(selectedRelease.creativeNotes || "");
                      setShowEditForm((v) => !v);
                      setShowRescheduleForm(false);
                      setShowPostponeForm(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRescheduleDate(selectedRelease.releaseDate || "");
                      setShowRescheduleForm((v) => !v);
                      setShowEditForm(false);
                      setShowPostponeForm(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reschedule</span>
                  </button>
                  {selectedRelease.status === "postponed" ? (
                    <button
                      type="button"
                      onClick={handleResumeRelease}
                      disabled={isUpdatingLifecycle}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-400 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPostponeForm((v) => !v);
                        setShowEditForm(false);
                        setShowRescheduleForm(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-400 cursor-pointer"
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
                    setLifecycleErrorNote(null);
                    setLifecycleModalMode("remove");
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-400 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive / Delete</span>
                </button>
              )}
            </div>
          </div>

          {/* Release Dossier Header */}
          <div className="bento-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl bg-[#23232A] border border-[var(--bento-border)] overflow-hidden shrink-0 shadow-md">
                <ProgressiveArtworkImage
                  src={activeCoverUrl}
                  alt={selectedRelease.title}
                  fallback={
                    <div className="flex flex-col items-center justify-center p-3 text-center text-zinc-400">
                      <Disc3 className="w-8 h-8 mb-1 opacity-80" />
                      <span className="text-[9px] font-mono uppercase tracking-wider">
                        Artwork Pending
                      </span>
                    </div>
                  }
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3 w-full">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                  <span className="rounded-md bg-[var(--accent-light)] border border-[var(--accent-border)] px-2 py-0.5 font-bold text-[var(--accent-pill-text)] uppercase">
                    {selectedRelease.releaseType || "Single"}
                  </span>
                  <span className="font-semibold text-[var(--bento-muted)]">
                    {selectedRelease.genre || "Independent"}
                  </span>
                  <span className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 font-bold text-emerald-400 tabular-nums">
                    {selectedRelease.releaseDate || "Date TBA"}
                    {activeReleasePlan?.daysUntilRelease !== null &&
                    activeReleasePlan?.daysUntilRelease !== undefined
                      ? ` (${
                          activeReleasePlan.daysUntilRelease >= 0
                            ? `T-${activeReleasePlan.daysUntilRelease}d`
                            : `T+${Math.abs(activeReleasePlan.daysUntilRelease)}d`
                        })`
                      : ""}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-bold uppercase ${
                      getLifecycleInfo(selectedRelease).cls
                    }`}
                  >
                    {getLifecycleInfo(selectedRelease).label}
                  </span>
                </div>

                <div>
                  <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)]">
                    {selectedRelease.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-[var(--bento-muted)] mt-0.5">
                    By <span className="text-[var(--bento-text)] font-medium">{selectedRelease.artistName}</span>
                    {selectedRelease.featuredArtists?.length
                      ? ` ft. ${selectedRelease.featuredArtists.join(", ")}`
                      : ""}
                    {` · ${releaseTracks.length} track${releaseTracks.length === 1 ? "" : "s"}`}
                  </p>
                </div>

                <div className="space-y-1.5 max-w-md">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-[var(--bento-muted)] font-semibold">Launch Readiness</span>
                    <span className="font-mono font-bold text-[var(--bento-text)]">
                      {selectedReadiness.pct}% ({selectedReadiness.completed}/{selectedReadiness.total})
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-color)] transition-all"
                      style={{ width: `${selectedReadiness.pct}%` }}
                    />
                  </div>
                </div>

                {(!activeCoverUrl || releaseTracks.length === 0) &&
                  !selectedRelease.archived &&
                  selectedRelease.status !== "cancelled" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs">
                      <span className="text-amber-200 font-medium">
                        Missing launch assets:{" "}
                        {[
                          !activeCoverUrl ? "Cover Artwork" : null,
                          releaseTracks.length === 0 ? "Master Audio" : null,
                        ]
                          .filter(Boolean)
                          .join(" & ")}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {!activeCoverUrl && (
                          <button
                            type="button"
                            onClick={() => coverInputRef.current?.click()}
                            className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-black cursor-pointer"
                          >
                            Upload Cover
                          </button>
                        )}
                        {releaseTracks.length === 0 && (
                          <button
                            type="button"
                            onClick={() => audioFileInputRef.current?.click()}
                            className="rounded-lg border border-amber-400/40 bg-black/25 px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                          >
                            Upload Audio
                          </button>
                        )}
                      </div>
                    </div>
                  )}
              </div>
            </div>

            {/* Inline Edit / Reschedule / Postpone / Archive Drawers */}
            {showEditForm && (
              <form
                onSubmit={handleEditSubmit}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                  <input
                    type="text"
                    value={editGenre}
                    onChange={(e) => setEditGenre(e.target.value)}
                    placeholder="Genre"
                    className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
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

            {/* 5 Canonical Release Tabs */}
            <div
              className="flex gap-1.5 overflow-x-auto pt-3 border-t border-[var(--bento-border)] no-scrollbar"
              role="tablist"
              aria-label="Release sections"
            >
              {(
                [
                  { id: "overview", label: "Overview", icon: <Target className="w-3.5 h-3.5" /> },
                  { id: "creative", label: "Creative & Artwork", icon: <ImageIcon className="w-3.5 h-3.5" /> },
                  { id: "promotion", label: "Promotion", icon: <Megaphone className="w-3.5 h-3.5" /> },
                  { id: "links", label: "Links & Distribution", icon: <Globe className="w-3.5 h-3.5" /> },
                  { id: "results", label: "Results", icon: <TrendingUp className="w-3.5 h-3.5" /> },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === t.id}
                  onClick={() => setDetailTab(t.id)}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold cursor-pointer transition-colors ${
                    detailTab === t.id
                      ? "bg-theme-accent text-white"
                      : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* ================================================================= */}
          {/* TAB 1: OVERVIEW                                                   */}
          {/* ================================================================= */}
          {detailTab === "overview" && (
            <div className="space-y-5">
              {/* Top Next Action + Readiness Checklist */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bento-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      Next Relevant Action
                    </p>
                    <span className="font-mono text-[10px] uppercase text-[var(--accent-pill-text)] font-bold">
                      Focus
                    </span>
                  </div>
                  {upcomingTasks[0] ? (
                    <div className="space-y-2">
                      <p className="text-sm font-bold text-[var(--bento-text)]">
                        {upcomingTasks[0].title}
                      </p>
                      <p className="text-xs text-[var(--bento-muted)]">
                        Target date: {upcomingTasks[0].targetDate || "TBA"}
                      </p>
                      <button
                        type="button"
                        onClick={() => void toggleTask(upcomingTasks[0])}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Task Complete</span>
                      </button>
                    </div>
                  ) : releaseConnection?.outcomeNextStep ? (
                    <div className="space-y-2">
                      <p className="text-sm font-bold text-[var(--bento-text)]">
                        {releaseConnection.outcomeNextStep.title}
                      </p>
                      <p className="text-xs text-[var(--bento-muted)]">
                        {releaseConnection.outcomeNextStep.reason}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          navigateOutcomeTarget(releaseConnection.outcomeNextStep.targetSection)
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        <span>{releaseConnection.outcomeNextStep.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : !activeCoverUrl ? (
                    <div className="space-y-2">
                      <p className="text-xs text-[var(--bento-muted)]">
                        Set up cover artwork to unlock visual deliverables and distribution prep.
                      </p>
                      <button
                        type="button"
                        onClick={() => setDetailTab("creative")}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        <span>Open Creative &amp; Artwork</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--bento-muted)]">
                      Add your next milestone below or inspect Links &amp; Distribution before launch day.
                    </p>
                  )}
                </div>

                <div className="bento-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      Release Readiness Criteria
                    </p>
                    <span className="font-mono text-[11px] font-bold text-[var(--bento-muted)] tabular-nums">
                      {selectedReadiness.completed}/{selectedReadiness.total}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {selectedReadiness.criteria.map((c) => (
                      <div
                        key={c.label}
                        className="flex items-center justify-between text-xs text-[var(--bento-muted)]"
                      >
                        <div className="flex items-center gap-2">
                          {c.complete ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-[var(--bento-subtle)]" />
                          )}
                          <span className={c.complete ? "text-[var(--bento-text)] font-medium" : ""}>
                            {c.label}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] uppercase">
                          {c.complete ? "Ready" : "Pending"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Rollout Tasks & Connected Career Objective */}
              <div className="bento-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)]">
                      Rollout Schedule &amp; Tasks ({completedTasks}/{milestones.length})
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Tasks stay anchored to {selectedRelease.releaseDate || "your target release date"}.
                    </p>
                  </div>
                  {milestones.length === 0 && (
                    <button
                      type="button"
                      disabled={seedingStarter}
                      onClick={() => void handleSyncStarterWorkflow()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{seedingStarter ? "Generating..." : "Seed T-21 to T+7 Tasks"}</span>
                    </button>
                  )}
                </div>

                <div className="grid gap-2 sm:grid-cols-[1fr_150px_auto]">
                  <input
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add release task (e.g. Submit DSP pitch, confirm master WAV)..."
                    className="min-h-10 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-xs text-[var(--bento-text)]"
                  />
                  <input
                    type="date"
                    value={newTaskDate}
                    onChange={(e) => setNewTaskDate(e.target.value)}
                    className="min-h-10 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-xs text-[var(--bento-text)]"
                  />
                  <button
                    type="button"
                    disabled={savingTask || !newTaskTitle.trim()}
                    onClick={() => void addTask()}
                    className="min-h-10 rounded-xl bg-theme-accent px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="mr-1 inline w-3.5 h-3.5" />
                    Add Task
                  </button>
                </div>

                {milestones.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-xs text-[var(--bento-muted)]">
                    No release tasks scheduled yet. Add your first task above or seed the starter rollout schedule.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {[...milestones]
                      .sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || ""))
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={savingTask}
                          onClick={() => void toggleTask(item)}
                          className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 text-left cursor-pointer"
                        >
                          {item.completed ? (
                            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-[var(--bento-subtle)] shrink-0" />
                          )}
                          <span
                            className={`flex-1 text-xs font-medium ${
                              item.completed ? "line-through text-[var(--bento-subtle)]" : "text-[var(--bento-text)]"
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--bento-muted)] tabular-nums">
                            {item.targetDate}
                          </span>
                        </button>
                      ))}
                  </div>
                )}

                {/* Career Objective Link */}
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                      <p className="text-xs font-bold text-[var(--bento-text)]">
                        Connected Career Objective
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.("home")}
                      className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      Open Home →
                    </button>
                  </div>
                  {goals.length === 0 ? (
                    <p className="text-xs text-[var(--bento-muted)]">
                      No career goals defined yet.
                    </p>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <select
                        value={selectedGoalId}
                        disabled={savingTask}
                        onChange={(e) => void saveLinkedCareerGoal(e.target.value)}
                        className="flex-1 min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-xs text-[var(--bento-text)]"
                      >
                        <option value="">Not linked to a career goal</option>
                        {goals.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title} ({g.status.replace(/_/g, " ")})
                          </option>
                        ))}
                      </select>
                      {activeGoalRecord?.targetOutcome && (
                        <span className="text-[11px] text-[var(--bento-muted)]">
                          Target: {activeGoalRecord.targetOutcome}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Private Master Audio Vault */}
              <div className="bento-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileAudio className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-[var(--bento-muted)]">
                        Private Master Audio Vault
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-0.5 text-[10px] font-mono text-[var(--bento-subtle)]">
                        <Lock className="w-2.5 h-2.5" /> Signed Private Playback
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)] mt-1">
                      {releaseTracks.length > 0
                        ? `${releaseTracks.length} Track${releaseTracks.length > 1 ? "s" : ""} Attached`
                        : "Add Master Audio Tracks"}
                    </h3>
                  </div>

                  {selectedRelease.status !== "cancelled" && !selectedRelease.archived && (
                    <button
                      type="button"
                      disabled={audioUploading}
                      onClick={() => audioFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {audioUploading
                          ? `Uploading ${audioUploadProgress}%`
                          : releaseTracks.length > 0
                          ? "Add Track(s)"
                          : "Upload Track(s)"}
                      </span>
                    </button>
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
                      Validating audio signature &amp; storing privately ({audioUploadProgress}%)...
                    </p>
                  </div>
                )}

                {audioError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-300">
                    <span>{audioError}</span>
                    <button
                      type="button"
                      onClick={() => audioFileInputRef.current?.click()}
                      className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Retry Upload
                    </button>
                  </div>
                )}

                {releaseTracks.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 text-xs text-[var(--bento-muted)]">
                    No audio tracks attached yet. Upload `.mp3`, `.wav`, `.flac`, `.m4a`, or `.aac` masters for private workspace playback. Master files are never exposed publicly.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {releaseTracks.map((track, index) => {
                      const isPlaying = playingTrackId === track.id;
                      const isLegacyAlias = track.id.startsWith("legacy_");
                      return (
                        <div
                          key={track.id}
                          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="font-mono text-xs font-bold text-[var(--bento-subtle)] w-5 shrink-0">
                                {String(track.trackNumber || index + 1).padStart(2, "0")}
                              </span>
                              {editingTrackId === track.id ? (
                                <div className="flex items-center gap-1.5 flex-1">
                                  <input
                                    type="text"
                                    value={editingTrackTitle}
                                    onChange={(e) => setEditingTrackTitle(e.target.value)}
                                    className="flex-1 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1 text-xs text-[var(--bento-text)]"
                                  />
                                  <button
                                    type="button"
                                    disabled={trackBusy}
                                    onClick={() => void handleRenameTrack(track.id)}
                                    className="rounded-lg bg-theme-accent px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTrackId(null)}
                                    className="rounded-lg bg-[var(--bento-elevated)] px-2 py-1 text-[11px] text-[var(--bento-muted)] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                                    {track.title}
                                  </p>
                                  <p className="text-[10px] text-[var(--bento-subtle)]">
                                    {track.format} · {formatAudioBytes(track.sizeBytes)}
                                  </p>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={audioStreamLoadingId === track.id}
                                onClick={() => void handlePlayTrack(track)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-pill-text)] cursor-pointer"
                              >
                                <Play className="w-3 h-3" />
                                <span>
                                  {audioStreamLoadingId === track.id
                                    ? "Loading..."
                                    : isPlaying
                                    ? "Hide Player"
                                    : "Listen"}
                                </span>
                              </button>

                              {!isLegacyAlias && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTrackId(track.id);
                                      setEditingTrackTitle(track.title);
                                    }}
                                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                                  >
                                    Rename
                                  </button>
                                  {releaseTracks.length > 1 && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={index === 0 || trackBusy}
                                        onClick={() => void handleMoveTrack(index, -1)}
                                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1 text-[var(--bento-muted)] disabled:opacity-30 cursor-pointer"
                                        aria-label="Move track up"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={index === releaseTracks.length - 1 || trackBusy}
                                        onClick={() => void handleMoveTrack(index, 1)}
                                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1 text-[var(--bento-muted)] disabled:opacity-30 cursor-pointer"
                                        aria-label="Move track down"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplacingTrackId(track.id);
                                      replaceTrackInputRef.current?.click();
                                    }}
                                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                                  >
                                    Replace
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmRemoveTrackId((cur) =>
                                        cur === track.id ? null : track.id
                                      )
                                    }
                                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-400 cursor-pointer"
                                    aria-label="Remove track"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {isPlaying && audioStreamUrl && (
                            <div className="pt-1 space-y-1">
                              <audio controls preload="metadata" src={audioStreamUrl} className="w-full h-9" />
                            </div>
                          )}

                          {confirmRemoveTrackId === track.id && (
                            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-rose-200">
                                Remove &ldquo;{track.title}&rdquo; from this release?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveTrackId(null)}
                                  className="rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] text-[var(--bento-text)] cursor-pointer"
                                >
                                  Keep
                                </button>
                                <button
                                  type="button"
                                  disabled={trackBusy}
                                  onClick={() => void handleConfirmRemoveTrack(track.id)}
                                  className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                                >
                                  {trackBusy ? "Removing..." : "Confirm Remove"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: CREATIVE & ARTWORK                                         */}
          {/* ================================================================= */}
          {detailTab === "creative" && (
            <div className="space-y-5">
              {/* Cover Artwork Status & Single Context-Aware Primary Action */}
              <div className="bento-card p-5 space-y-4">
                <div className="flex flex-col md:flex-row gap-5 items-start">
                  <div className="w-40 h-40 rounded-2xl bg-[#23232A] border border-[var(--bento-border)] overflow-hidden shrink-0 shadow-md">
                    <ProgressiveArtworkImage
                      src={activeCoverUrl}
                      alt={selectedRelease.title}
                      fallback={
                        <div className="flex flex-col items-center justify-center p-4 text-center text-zinc-400">
                          <Disc3 className="w-9 h-9 mb-1 opacity-75" />
                          <span className="font-mono text-[10px] uppercase tracking-wider">
                            Cover Pending
                          </span>
                        </div>
                      }
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-3">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-bold">
                        Cover Artwork Production
                      </p>
                      <h3 className="text-lg font-bold text-[var(--bento-text)] mt-0.5">
                        {coverMilestoneStatus === "awaiting_review"
                          ? "Artwork Proof Ready for Review"
                          : coverMilestoneStatus === "revision_requested"
                          ? "Artwork Revision Requested"
                          : coverInActiveProduction
                          ? "Cover Artwork In Studio Production"
                          : activeCoverUrl
                          ? "Approved Cover Artwork Ready"
                          : "Cover Artwork Needed"}
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] mt-1">
                        {coverMilestoneStatus === "awaiting_review"
                          ? "Review the delivered proof below, approve it to unlock distribution and rollout assets, or submit revision feedback."
                          : coverMilestoneStatus === "revision_requested"
                          ? "Your revision feedback is queued with the production team."
                          : coverInActiveProduction
                          ? "Your cover artwork brief is active with the production team. Proofs will appear here once ready."
                          : activeCoverUrl
                          ? "Cover artwork is attached to this release and synced across your distribution dossier."
                          : "Upload your own square master cover or request cover artwork production from the KeedoHub team."}
                      </p>
                    </div>

                    {/* SINGLE Context-Aware Cover Artwork Primary CTA + File Upload */}
                    {selectedRelease.status !== "cancelled" && !selectedRelease.archived && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        {coverMilestoneStatus === "awaiting_review" && coverJob ? (
                          <button
                            type="button"
                            disabled={isReviewActionBusy}
                            onClick={handleApproveCover}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>{isReviewActionBusy ? "Approving..." : "Approve Artwork"}</span>
                          </button>
                        ) : coverMilestoneStatus === "revision_requested" ? (
                          <button
                            type="button"
                            onClick={() => onNavigateSection?.("promotion-deliverables")}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-300 cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>Track Revision in Promotion &amp; Deliverables</span>
                          </button>
                        ) : coverInActiveProduction ? (
                          <button
                            type="button"
                            onClick={() => onNavigateSection?.("promotion-deliverables")}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-300 cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>View Production Status</span>
                          </button>
                        ) : activeCoverUrl ? (
                          <button
                            type="button"
                            onClick={handleDownloadApprovedCover}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                            <span>Download Approved Artwork</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowCoverRequestDrawer((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>Request Artwork</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={coverUploading}
                          onClick={() => coverInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                          <span>
                            {coverUploading
                              ? "Inspecting Cover..."
                              : activeCoverUrl
                              ? "Upload New Cover File"
                              : "Upload Cover File"}
                          </span>
                        </button>
                      </div>
                    )}

                    {selectedRelease.coverMetadata && (
                      <p className="text-[11px] font-mono text-[var(--bento-subtle)]">
                        Inspected Cover: {selectedRelease.coverMetadata.width}×
                        {selectedRelease.coverMetadata.height}px ·{" "}
                        {(selectedRelease.coverMetadata.mimeType || "image")
                          .replace(/^image\//i, "")
                          .toUpperCase()}{" "}
                        · Ratio {selectedRelease.coverMetadata.aspectRatio}
                      </p>
                    )}

                    {coverError && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                        {coverError}
                      </div>
                    )}
                    {coverWarnings.length > 0 && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1">
                        {coverWarnings.map((w, idx) => (
                          <p key={idx} className="text-[11px] text-amber-200 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{w}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Inline Request Artwork Form */}
                {showCoverRequestDrawer && (
                  <form
                    onSubmit={handleRequestCoverArtwork}
                    className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bento-bg)] p-4 space-y-3"
                  >
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      Commission Cover Artwork for &ldquo;{selectedRelease.title}&rdquo;
                    </p>
                    <textarea
                      rows={3}
                      value={coverRequestNotes}
                      onChange={(e) => setCoverRequestNotes(e.target.value)}
                      placeholder="Describe mood, visual symbolism, palette, and typography references for our art direction team..."
                      className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-xs text-[var(--bento-text)]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCoverRequestDrawer(false)}
                        className="rounded-xl border border-[var(--bento-border)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={coverRequestBusy}
                        className="rounded-xl bg-theme-accent px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        {coverRequestBusy ? "Submitting..." : "Submit Artwork Brief"}
                      </button>
                    </div>
                  </form>
                )}

                {/* Inline Cover Proof Review Box */}
                {coverJob &&
                  (coverMilestoneStatus === "awaiting_review" ||
                    coverMilestoneStatus === "revision_requested") && (
                    <div className="rounded-2xl border border-amber-500/35 bg-amber-500/5 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[var(--bento-text)]">
                            Delivered Cover Proof Versions
                          </p>
                          {coverJob.clientVisibleNotes && (
                            <p className="text-[11px] text-[var(--bento-muted)]">
                              {coverJob.clientVisibleNotes}
                            </p>
                          )}
                        </div>
                        {coverMilestoneStatus === "awaiting_review" && (
                          <button
                            type="button"
                            onClick={() => setShowRevisionInput((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Request Revision</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {coverJob.deliverables.flatMap((d) =>
                          (d.versions || []).map((v) => (
                            <div
                              key={v.id}
                              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2 space-y-1.5"
                            >
                              {v.previewUrl && (
                                <div className="aspect-square rounded-lg overflow-hidden bg-[#23232A]">
                                  <ProgressiveArtworkImage src={v.previewUrl} alt={v.title} />
                                </div>
                              )}
                              <p className="text-[11px] font-bold text-[var(--bento-text)] truncate">
                                {v.title}
                              </p>
                              <p className="text-[10px] text-[var(--bento-muted)]">
                                v{v.versionNumber}
                              </p>
                            </div>
                          ))
                        )}
                      </div>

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

              {/* Release Rollout Creative Deliverables */}
              <div className="bento-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span>Release Rollout Deliverables</span>
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Commission or track creative assets tailored for each release stage.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveStageFilter("all")}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        activeStageFilter === "all"
                          ? "bg-theme-accent text-white"
                          : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)]"
                      }`}
                    >
                      All Stages
                    </button>
                    {STAGE_META.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setActiveStageFilter(st.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          activeStageFilter === st.id
                            ? "bg-theme-accent text-white"
                            : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)]"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {showPlanSkeleton ? (
                  <DeliverablesGridSkeleton count={4} />
                ) : deliverablesByStage.every((g) => g.items.length === 0) ? (
                  <p className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-xs text-[var(--bento-muted)]">
                    No staged rollout deliverables configured for this filter.
                  </p>
                ) : (
                  <div className="space-y-5">
                    {deliverablesByStage.map((stageGroup) => {
                      if (stageGroup.items.length === 0) return null;
                      return (
                        <div key={stageGroup.id} className="space-y-2.5">
                          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-1.5">
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-text)]">
                                {stageGroup.label}
                              </h4>
                              <p className="text-[11px] text-[var(--bento-subtle)]">
                                {stageGroup.subtitle}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {stageGroup.items.map((item) => {
                              const badge = formatDeliverableStatus(item.status);
                              const isLocked = !item.unlocked;
                              const isBusy = requestingKey === item.key;
                              const previewAsset = item.deliveredAssets?.[0];
                              const previewImgUrl =
                                previewAsset &&
                                ((previewAsset.metadata?.previewUrl as string | undefined) ||
                                  previewAsset.url);

                              return (
                                <div
                                  key={item.key}
                                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col justify-between gap-2.5"
                                >
                                  {previewImgUrl && (
                                    <div className="h-24 w-full rounded-xl overflow-hidden bg-[#23232A] border border-[var(--bento-border)]">
                                      <ProgressiveArtworkImage src={previewImgUrl} alt={item.title} />
                                    </div>
                                  )}
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        {isLocked && (
                                          <Lock className="w-3 h-3 text-[var(--bento-subtle)] shrink-0" />
                                        )}
                                        <h5 className="text-xs font-bold text-[var(--bento-text)] truncate">
                                          {item.title}
                                        </h5>
                                      </div>
                                      <p className="text-[10px] text-[var(--bento-subtle)] mt-0.5">
                                        {item.offsetLabel} · {item.format}
                                      </p>
                                    </div>
                                    <span
                                      className={`rounded-md px-2 py-0.5 text-[9px] font-mono font-bold border shrink-0 ${badge.cls}`}
                                    >
                                      {badge.label}
                                    </span>
                                  </div>

                                  <p className="text-[11px] text-[var(--bento-muted)]">
                                    {isLocked && item.lockReason
                                      ? item.lockReason
                                      : item.whyItMatters || item.rationale}
                                  </p>

                                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
                                    <span className="text-[10px] text-[var(--bento-subtle)] truncate">
                                      {item.includedByTier ? "Included in Plan" : item.entitlementNote}
                                    </span>
                                    {item.status === "delivered" ||
                                    item.status === "in_production" ||
                                    item.status === "requested" ||
                                    item.status === "awaiting_review" ||
                                    item.status === "revision_requested" ||
                                    item.status === "approved" ? (
                                      <button
                                        type="button"
                                        onClick={() => onNavigateSection?.("promotion-deliverables")}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent-pill-text)] cursor-pointer shrink-0"
                                      >
                                        <span>
                                          {item.status === "delivered"
                                            ? "Download"
                                            : item.status === "awaiting_review"
                                            ? "Review Proof"
                                            : "Track Deliverable"}
                                        </span>
                                        <ArrowRight className="w-3 h-3" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => void handleRequestDeliverable(item)}
                                        disabled={isLocked || isBusy}
                                        className={`inline-flex items-center rounded-lg px-2.5 py-1 text-[10px] font-bold border shrink-0 ${
                                          isLocked
                                            ? "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-subtle)] cursor-not-allowed"
                                            : "bg-[var(--bento-card)] hover:bg-[var(--accent-light)] border-[var(--bento-border)] hover:border-[var(--accent-border)] text-[var(--bento-text)] cursor-pointer"
                                        }`}
                                      >
                                        {isBusy
                                          ? "Requesting..."
                                          : isLocked
                                          ? "Cover Needed"
                                          : "Request"}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Admin-Synced Studio Creative Products */}
              {catalogProducts.length > 0 && (
                <div className="bento-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[var(--bento-text)]">
                        Studio Creative Products
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)]">
                        Commission published KeedoHub deliverables directly for &ldquo;{selectedRelease.title}&rdquo;.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.("promotion-deliverables")}
                      className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      View All in Creative Dept →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {catalogProducts.slice(0, 4).map((prod) => (
                      <div
                        key={prod.id}
                        className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase text-[var(--bento-subtle)]">
                              {prod.category.replace(/_/g, " ")}
                            </span>
                            <span className="font-mono text-[10px] uppercase text-[var(--accent-pill-text)]">
                              {prod.tierAccess === "pro" ? "Pro" : "Included"}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[var(--bento-text)] leading-snug">
                            {prod.title}
                          </p>
                          <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">
                            {prod.deliverableFormat}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={commissioningProdId === prod.id}
                          onClick={() => void handleCommissionCatalogProduct(prod)}
                          className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                        >
                          {commissioningProdId === prod.id
                            ? "Requesting..."
                            : !prod.eligibleForPlan && prod.tierAccess === "pro"
                            ? "Upgrade to Pro"
                            : "Commission for Release"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: PROMOTION                                                  */}
          {/* ================================================================= */}
          {detailTab === "promotion" && (
            <div className="space-y-5">
              {/* Release-Specific Press & Rights Documents */}
              {releaseDocTemplates.length > 0 && (
                <div className="bento-card p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--bento-text)]">
                        Release Press &amp; Rights Documents
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)]">
                        Release-specific templates linked directly to &ldquo;{selectedRelease.title}&rdquo;. Request only what you need.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.("documents")}
                      className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      Open Documents Library →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {releaseDocTemplates.map((tpl) => {
                      const existingReq = releaseDocRequests.find(
                        (r) =>
                          r.templateId === tpl.id &&
                          r.releaseId === selectedRelease.id &&
                          !["cancelled", "rejected"].includes(r.status)
                      );
                      return (
                        <div
                          key={tpl.id}
                          className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-[var(--bento-text)]">{tpl.name}</p>
                            <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">
                              {tpl.description}
                            </p>
                          </div>
                          {existingReq ? (
                            <span className="inline-block font-mono text-[10px] font-bold uppercase text-emerald-400">
                              {existingReq.status.replace(/_/g, " ")}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={requestingDocTplId === tpl.id}
                              onClick={() => void handleRequestReleaseDocument(tpl)}
                              className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                            >
                              {requestingDocTplId === tpl.id
                                ? "Requesting..."
                                : "Request for Release"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeWorkspace?.id && (
                <ReleaseCampaignKitPanel
                  workspaceId={activeWorkspace.id}
                  release={selectedRelease}
                  onNotify={onNotify}
                  onUpdated={async () => {
                    await refreshWorkspace();
                    await loadReleaseWorkspaceData();
                  }}
                />
              )}

              {/* Release-Linked Promotion & Deliverables */}
              <div className="bento-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)]">
                      Release Promotional Assets &amp; Deliverables
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Promotional materials, proofs, and approved campaign copy linked to &ldquo;{selectedRelease.title}&rdquo;.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateSection?.("promotion-deliverables")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                  >
                    <span>Open Promotion &amp; Deliverables</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {promoDeliverables.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-xs text-[var(--bento-muted)]">
                    No promotional deliverables have been delivered for this release yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {promoDeliverables.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                            {item.title}
                          </p>
                          <p className="text-[10px] font-mono text-[var(--bento-muted)]">
                            {item.category} · {item.statusLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateSection?.("promotion-deliverables")}
                          className="shrink-0 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick Release Promo Schedule Item */}
                <div className="pt-2 border-t border-[var(--bento-border)] space-y-2.5">
                  <p className="text-xs font-bold text-[var(--bento-text)]">
                    Scheduled Release Posts ({contentItems.length})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-[1fr_150px_auto]">
                    <input
                      value={newPromoTitle}
                      onChange={(e) => setNewPromoTitle(e.target.value)}
                      placeholder="Log a promotional post or teaser date..."
                      className="min-h-10 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-xs text-[var(--bento-text)]"
                    />
                    <input
                      type="date"
                      value={newPromoDate}
                      onChange={(e) => setNewPromoDate(e.target.value)}
                      className="min-h-10 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-xs text-[var(--bento-text)]"
                    />
                    <button
                      type="button"
                      disabled={savingTask || !newPromoTitle.trim()}
                      onClick={() => void addPromoItem()}
                      className="min-h-10 rounded-xl bg-theme-accent px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="mr-1 inline w-3.5 h-3.5" />
                      Add Promo Note
                    </button>
                  </div>
                  {contentItems.map((ci) => (
                    <div
                      key={ci.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--bento-text)] truncate">
                          {ci.title}
                        </p>
                        <p className="text-[10px] text-[var(--bento-muted)]">
                          {ci.platform} · {ci.status}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-[var(--bento-muted)] tabular-nums">
                        {ci.scheduledDate}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Press Snippet, Hooks & KH / CULTURE Spotlight */}
              <div className="bento-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--bento-text)]">
                    Launch Copy, Press Snippet &amp; Editorial Spotlight
                  </h3>
                  <button
                    type="button"
                    onClick={() => void copyText(pressSnippetText, "Press snippet")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Press Snippet</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {generatedHooks.map((hook, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[var(--bento-text)]"
                    >
                      <span>{hook}</span>
                      <button
                        type="button"
                        onClick={() => void copyText(hook, "Caption hook")}
                        className="text-[11px] font-bold text-[var(--accent-pill-text)] shrink-0 cursor-pointer"
                      >
                        Copy
                      </button>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-[var(--bento-text)]">
                        KH / CULTURE Release Spotlight
                      </p>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          spotlightStatus?.status === "published"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : spotlightStatus?.status === "draft"
                            ? "bg-amber-500/15 text-amber-400"
                            : "bg-[var(--bento-bg)] text-[var(--bento-subtle)] border border-[var(--bento-border)]"
                        }`}
                      >
                        {spotlightStatus?.status === "published"
                          ? "Published"
                          : spotlightStatus?.status === "draft"
                          ? "Draft · Editor Review"
                          : "Not Drafted"}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {spotlightStatus?.status === "published"
                        ? "Published on KH / CULTURE."
                        : spotlightStatus?.status === "draft"
                        ? "Saved for editorial team review."
                        : "Submit a release spotlight draft using your stored cover art and story."}
                    </p>
                  </div>
                  {spotlightStatus?.status === "published" ? (
                    <a
                      href={`/journal/${encodeURIComponent(spotlightStatus.slug)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 text-xs font-bold text-[var(--bento-text)]"
                    >
                      <span>View Feature</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={draftingSpotlight}
                      onClick={() => void handleSaveEditorialSpotlightDraft()}
                      className="shrink-0 min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--bento-bg)] px-3.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                    >
                      <FileText className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                      <span>
                        {draftingSpotlight
                          ? "Saving..."
                          : spotlightStatus?.status === "draft"
                          ? "Refresh Spotlight Draft"
                          : "Submit Spotlight Draft"}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {activeWorkspace?.id && (
                <ReleaseGrowthPlanPanel
                  workspaceId={activeWorkspace.id}
                  release={selectedRelease}
                  onNotify={onNotify}
                  onSaved={async () => {
                    await refreshWorkspace();
                    await loadReleaseWorkspaceData();
                  }}
                />
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: LINKS & DISTRIBUTION                                       */}
          {/* ================================================================= */}
          {detailTab === "links" && (
            <div className="space-y-5">
              <ReleaseDestinationsPanel
                workspaceId={activeWorkspace?.id || ""}
                release={selectedRelease}
                onNotify={onNotify}
                onUpdated={async () => {
                  await refreshWorkspace();
                  await loadReleaseWorkspaceData();
                }}
              />

              {/* Additional Smart Links, Public Page & QR Code */}
              <div className="bento-card p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="md:col-span-2 space-y-3">
                    <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span>Public Release Page &amp; Additional Links</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={smartAudiomack}
                        onChange={(e) => setSmartAudiomack(e.target.value)}
                        placeholder="Audiomack URL"
                        className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                      <input
                        type="text"
                        value={smartBoomplay}
                        onChange={(e) => setSmartBoomplay(e.target.value)}
                        placeholder="Boomplay URL"
                        className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                      <input
                        type="text"
                        value={smartPresave}
                        onChange={(e) => setSmartPresave(e.target.value)}
                        placeholder="External Pre-Save URL"
                        className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      />
                    </div>

                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={releasePublicEnabled}
                          onChange={(e) => setReleasePublicEnabled(e.target.checked)}
                        />
                        <Globe className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                        <span>Enable Public Release Page (/r/{resolvedReleaseSlug})</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={releasePublicSlug}
                          onChange={(e) =>
                            setReleasePublicSlug(
                              e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")
                            )
                          }
                          placeholder={resolvedReleaseSlug}
                          className="w-36 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-mono text-[var(--bento-text)]"
                        />
                        {releasePublicEnabled && (
                          <a
                            href={`/r/${resolvedReleaseSlug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-bold text-[var(--accent-pill-text)] underline"
                          >
                            Preview
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={linksSaving}
                        onClick={() => void handleSaveSmartLinksAndPublic()}
                        className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{linksSaving ? "Saving..." : "Save Links & Public Settings"}</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex flex-col items-center justify-between text-center space-y-3">
                    <div className="rounded-xl bg-white p-2 border border-zinc-200 w-[164px] h-[164px] flex items-center justify-center">
                      <img
                        src={qrDataUri}
                        alt={`QR code for ${selectedRelease.title}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <p className="text-[11px] font-bold text-[var(--bento-text)]">
                      Release Smart-Link QR
                    </p>
                    <button
                      type="button"
                      onClick={downloadQrSvg}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download QR SVG</span>
                    </button>
                  </div>
                </div>
              </div>

              <ReleaseDistributionReadinessPanel
                workspaceId={activeWorkspace?.id || ""}
                release={selectedRelease}
                onNotify={onNotify}
                onNavigateSection={(sec) => {
                  if (sec === "creative" || sec === "artwork") {
                    setDetailTab("creative");
                  } else {
                    onNavigateSection?.(sec);
                  }
                }}
                onSelectReleaseTab={(t) => {
                  if (t === "creative") setDetailTab("creative");
                  else if (t === "links") setDetailTab("links");
                  else setDetailTab("overview");
                }}
                onRefresh={async () => {
                  await refreshWorkspace();
                  await loadReleaseWorkspaceData();
                }}
              />
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 5: RESULTS                                                    */}
          {/* ================================================================= */}
          {detailTab === "results" && (
            <div className="bento-card p-5 space-y-5">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[var(--bento-text)]">
                  Release Performance &amp; Outcomes
                </h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  Only explicitly measured KeedoHub page/link events and your own recorded numbers appear here. External streaming analytics are not fabricated.
                </p>
              </div>

              {/* System-Measured KeedoHub Activity */}
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--bento-text)]">
                    KeedoHub Smart Link &amp; Fan Activity
                  </p>
                  <span className="font-mono text-[10px] uppercase text-emerald-400 font-bold">
                    Measured
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3">
                    <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Page Views</p>
                    <p className="text-lg font-bold text-[var(--bento-text)] mt-0.5">
                      {releaseConnection?.recordedOutcomes.measuredPageViews ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3">
                    <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Link Clicks</p>
                    <p className="text-lg font-bold text-[var(--bento-text)] mt-0.5">
                      {releaseConnection?.recordedOutcomes.measuredSmartLinkClicks ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3">
                    <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Fan Signups</p>
                    <p className="text-lg font-bold text-[var(--bento-text)] mt-0.5">
                      {releaseConnection?.recordedOutcomes.measuredFanSignups ?? 0}
                    </p>
                  </div>
                </div>
              </div>

              {/* Artist-Entered Outcomes Form */}
              <form
                onSubmit={saveRecordedOutcomes}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--bento-text)]">
                    Artist-Entered Release Outcomes
                  </p>
                  <span className="font-mono text-[10px] uppercase text-[var(--accent-pill-text)] font-bold">
                    Self-Reported
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                      Streams
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={streamsEntered}
                      onChange={(e) => setStreamsEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                      Pre-saves
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={preSavesEntered}
                      onChange={(e) => setPreSavesEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                      Playlist Adds
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={playlistAddsEntered}
                      onChange={(e) => setPlaylistAddsEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                      Shares
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={sharesEntered}
                      onChange={(e) => setSharesEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                    Outcome &amp; Learning Notes
                  </label>
                  <textarea
                    rows={2}
                    value={outcomeNotes}
                    onChange={(e) => setOutcomeNotes(e.target.value)}
                    placeholder="Record press responses, audience feedback, or key campaign learnings..."
                    className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--bento-subtle)]">
                    External DSP sync: Not connected
                  </span>
                  <button
                    type="submit"
                    disabled={savingTask}
                    className="bg-theme-accent inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingTask ? "Saving..." : "Save Outcomes"}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Contextual Documents Link */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <FileText className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
              <p className="text-xs text-[var(--bento-muted)]">
                Need press kits or collaborator splits for this release? Open{" "}
                <span className="font-bold text-[var(--bento-text)]">Documents</span> for Release One-Sheets, EPKs, and Split Sheets.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection?.("documents")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer shrink-0"
            >
              <span>Open Documents</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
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
                  Genre
                </label>
                <input
                  type="text"
                  value={newGenre}
                  onChange={(e) => setNewGenre(e.target.value)}
                  placeholder={dnaGenre || "e.g. Afro-Soul, Alt-R&B"}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[var(--bento-text)]">
                    Cover Artwork *
                  </label>
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                    PNG / JPG / WEBP
                  </span>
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

              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[var(--bento-text)]">
                    Master Audio Track(s) *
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
                  {isSubmitting ? "Creating..." : "Create & Launch Release"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
