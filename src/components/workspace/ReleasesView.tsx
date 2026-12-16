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
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Download,
  Disc3,
  Search,
  Lock,
  Unlock,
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
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Edit3,
  Palette,
} from "lucide-react";
import {
  ArtistReleasePlan,
  CanonicalRolloutStage,
  ReleaseAiRecommendations,
  ReleaseBlueprintDocument,
  ReleaseDeliverableStatus,
  ReleaseTrack,
} from "../../types";
import {
  DeliverablesGridSkeleton,
  ReleasesListGridSkeleton,
  useDelayedLoading,
} from "../skeletons/ModuleSkeletons";
import { ReleaseGrowthPlanPanel } from "./ReleaseGrowthPlanPanel";
import { ReleaseLaunchRoom } from "./ReleaseLaunchRoom";

const STAGE_META: { id: CanonicalRolloutStage; label: string; subtitle: string }[] = [
  { id: "foundation", label: "Foundation", subtitle: "Artwork, messaging, creative direction" },
  { id: "pre_release", label: "Pre-release", subtitle: "Announcements, teasers, pre-saves" },
  { id: "release_day", label: "Release Day", subtitle: "Launch visuals, vertical clips, link assets" },
  { id: "post_release", label: "Post-release", subtitle: "Lyric moments, performance snippets, stories" },
];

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
        aria-label={`${alt} placeholder artwork`}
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
    releases,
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
    setArtworkLaunchIntent,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();

  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(
    workspaceNavIntent?.releaseId || activeReleaseId || releases[0]?.id || null
  );
  const [releasePlan, setReleasePlan] = useState<ArtistReleasePlan | null>(null);
  const [aiRecommendations, setAiRecommendations] = useState<ReleaseAiRecommendations | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const activeFetchSeqRef = useRef(0);

  const [isNewReleaseModalOpen, setIsNewReleaseModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [requestingKey, setRequestingKey] = useState<string | null>(null);

  // Stage accordion / filter (no tab proliferation)
  const [activeStageFilter, setActiveStageFilter] = useState<"all" | CanonicalRolloutStage>("all");

  // Lifecycle & Deletion modals (zero window.confirm)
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

  // Cover upload & Commission states
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverWarnings, setCoverWarnings] = useState<string[]>([]);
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
  const [replacingTrackId, setReplacingTrackId] = useState<string | null>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingTrackTitle, setEditingTrackTitle] = useState("");
  const [confirmRemoveTrackId, setConfirmRemoveTrackId] = useState<string | null>(null);
  const [trackBusy, setTrackBusy] = useState(false);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTrackInputRef = useRef<HTMLInputElement | null>(null);

  // Progressive Disclosure Sections: Blueprint, Visual Direction, Toolkit/Public/QR
  const [showDirectionPanel, setShowDirectionPanel] = useState(false);
  const [showToolkitPanel, setShowToolkitPanel] = useState(false);

  // Blueprint & Visual Direction form state
  const [bpSummary, setBpSummary] = useState("");
  const [bpPositioning, setBpPositioning] = useState("");
  const [bpAudience, setBpAudience] = useState("");
  const [bpHooks, setBpHooks] = useState("");
  const [bpStageFocus, setBpStageFocus] = useState("");
  const [dirVisualMood, setDirVisualMood] = useState("");
  const [dirPreferredImagery, setDirPreferredImagery] = useState("");
  const [dirTypography, setDirTypography] = useState("");
  const [dirNotes, setDirNotes] = useState("");
  const [blueprintSaving, setBlueprintSaving] = useState(false);

  // Smart Links, Public Page & QR state
  const [smartSpotify, setSmartSpotify] = useState("");
  const [smartApple, setSmartApple] = useState("");
  const [smartAudiomack, setSmartAudiomack] = useState("");
  const [smartBoomplay, setSmartBoomplay] = useState("");
  const [smartYoutube, setSmartYoutube] = useState("");
  const [smartPresave, setSmartPresave] = useState("");
  const [releasePublicEnabled, setReleasePublicEnabled] = useState(false);
  const [releasePublicSlug, setReleasePublicSlug] = useState("");

  // New Release Modal State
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
  const [newCreativeNotes, setNewCreativeNotes] = useState("");
  const [newAudioFiles, setNewAudioFiles] = useState<File[]>([]);
  const [newAutoSeedStarterWorkflow, setNewAutoSeedStarterWorkflow] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isNewReleaseModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsNewReleaseModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isNewReleaseModalOpen]);

  const visibleReleases = useMemo(
    () => releases.filter((r) => !r.archived && r.status !== "archived"),
    [releases]
  );

  const selectedRelease =
    visibleReleases.find((r) => r.id === selectedReleaseId) || visibleReleases[0] || null;

  useEffect(() => {
    if (
      workspaceNavIntent?.releaseId &&
      visibleReleases.some((r) => r.id === workspaceNavIntent.releaseId)
    ) {
      setSelectedReleaseId(workspaceNavIntent.releaseId);
      setActiveReleaseId(workspaceNavIntent.releaseId);
    }
  }, [workspaceNavIntent?.releaseId, workspaceNavIntent?.ts, visibleReleases, setActiveReleaseId]);

  useEffect(() => {
    if (
      (!selectedReleaseId || !visibleReleases.some((r) => r.id === selectedReleaseId)) &&
      visibleReleases.length > 0
    ) {
      const nextId =
        activeReleaseId && visibleReleases.some((r) => r.id === activeReleaseId)
          ? activeReleaseId
          : visibleReleases[0].id;
      setSelectedReleaseId(nextId);
      setActiveReleaseId(nextId);
    }
  }, [visibleReleases, selectedReleaseId, activeReleaseId, setActiveReleaseId]);

  const loadReleasePlanAndStrategy = useCallback(async () => {
    if (!activeWorkspace?.id || !selectedRelease?.id) {
      setReleasePlan(null);
      setAiRecommendations(null);
      setIsLoadingPlan(false);
      return;
    }
    const fetchSeq = ++activeFetchSeqRef.current;
    setIsLoadingPlan(true);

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

    api.releases
      .getAiRecommendations(activeWorkspace.id, selectedRelease.id)
      .then((recRes) => {
        if (activeFetchSeqRef.current !== fetchSeq) return;
        if (recRes?.recommendations) setAiRecommendations(recRes.recommendations);
      })
      .catch(() => {
        // non-blocking
      });
  }, [activeWorkspace?.id, selectedRelease?.id, selectedRelease?.updatedAt]);

  // Hydrate inline editors from selectedRelease & plan
  useEffect(() => {
    loadReleasePlanAndStrategy();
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
    setConfirmRemoveTrackId(null);
    setEditingTrackId(null);
    setAudioUploadProgress(0);
  }, [loadReleasePlanAndStrategy]);

  useEffect(() => {
    if (!selectedRelease) return;
    const bp: ReleaseBlueprintDocument | undefined =
      selectedRelease.releaseBlueprint || releasePlan?.releaseBlueprint;
    setBpSummary(bp?.summary || "");
    setBpPositioning(bp?.positioning || "");
    setBpAudience(bp?.targetAudience || "");
    setBpHooks((bp?.hooks || []).join("\n"));
    setBpStageFocus(
      typeof bp?.stageFocus === "string"
        ? bp.stageFocus
        : bp?.stageFocus?.foundation || bp?.stageFocus?.pre_release || ""
    );

    const vd = selectedRelease.visualDirectionOverride || {};
    setDirVisualMood(vd.visualMood || "");
    setDirPreferredImagery(vd.preferredImagery || "");
    setDirTypography(vd.typographyCharacter || "");
    setDirNotes(vd.directionNotes || "");

    const sl = selectedRelease.smartLinks || {};
    setSmartSpotify(sl.spotify || selectedRelease.streamingLink || "");
    setSmartApple(sl.appleMusic || "");
    setSmartAudiomack(sl.audiomack || "");
    setSmartBoomplay(sl.boomplay || "");
    setSmartYoutube(sl.youtube || "");
    setSmartPresave(sl.presave || selectedRelease.preSaveLink || "");
    setReleasePublicEnabled(Boolean(selectedRelease.publicEnabled));
    setReleasePublicSlug(selectedRelease.publicSlug || "");

    if (selectedRelease.coverMetadata?.warnings) {
      setCoverWarnings(selectedRelease.coverMetadata.warnings);
    } else {
      setCoverWarnings([]);
    }
  }, [selectedRelease, releasePlan?.releaseBlueprint]);

  // Derive normalized tracks list (supports legacy single-track fallback cleanly)
  const releaseTracks: ReleaseTrack[] = useMemo(() => {
    if (!selectedRelease) return [];
    if (Array.isArray(selectedRelease.tracks) && selectedRelease.tracks.length > 0) {
      return [...selectedRelease.tracks]
        .map((t) => ({
          ...t,
          audioAssetId: t.audioAssetId || t.assetId || "",
        }))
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
        const cleanTitle = file.name.replace(/\.[^/.]+$/, "");
        await api.releases.uploadTrack(activeWorkspace.id, selectedRelease.id, file, {
          ...(targetTrackId ? { trackId: targetTrackId } : {}),
          trackTitle: cleanTitle,
          onProgress: (pct) => {
            const overall = Math.round(((i + pct / 100) / list.length) * 100);
            setAudioUploadProgress(overall);
          },
        });
      }
      setPlayingTrackId(null);
      setAudioStreamUrl(null);
      await refreshWorkspace();
      await loadReleasePlanAndStrategy();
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
    const orderedIds = next.map((t) => t.id);
    setTrackBusy(true);
    try {
      await api.releases.reorderTracks(activeWorkspace.id, selectedRelease.id, orderedIds);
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
      await loadReleasePlanAndStrategy();
      onNotify("Track removed from release.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Failed to remove track", "error");
    } finally {
      setTrackBusy(false);
    }
  };

  // --- Cover Artwork Upload Handler ---
  const handleCoverUpload = async (file: File) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setCoverError(null);
    setCoverUploading(true);
    try {
      const res = await api.releases.uploadCover(activeWorkspace.id, selectedRelease.id, file);
      setCoverWarnings(res.inspection?.warnings || []);
      await refreshWorkspace();
      await loadReleasePlanAndStrategy();
      onNotify(
        res.inspection?.warnings?.length
          ? `Cover uploaded (${res.inspection.width}×${res.inspection.height}px) with quality notes.`
          : `Cover uploaded (${res.inspection.width}×${res.inspection.height}px) and synced to Library.`,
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

  // --- New Release Handler ---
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
        creativeNotes: newCreativeNotes.trim(),
        lyrics: { fullText: newLyrics.trim() },
        assetKitStatus: {},
        autoSeedStarterWorkflow: newAutoSeedStarterWorkflow,
      } as any);

      if (created?.id && newAudioFiles.length > 0 && activeWorkspace?.id) {
        let uploadedCount = 0;
        for (const f of newAudioFiles) {
          try {
            await api.releases.uploadTrack(activeWorkspace.id, created.id, f, {
              trackTitle: f.name.replace(/\.[^/.]+$/, ""),
            });
            uploadedCount++;
          } catch {
            // report partial honestly below
          }
        }
        await refreshWorkspace();
        onNotify(
          uploadedCount === newAudioFiles.length
            ? `Release "${newTitle}" created with ${uploadedCount} audio track${uploadedCount > 1 ? "s" : ""}.`
            : `Release "${newTitle}" created (${uploadedCount}/${newAudioFiles.length} tracks uploaded).`,
          uploadedCount > 0 ? "success" : "info"
        );
      } else {
        onNotify(
          newAutoSeedStarterWorkflow
            ? `Release "${newTitle}" created with starter rollout tasks and promo drafts.`
            : `Release "${newTitle}" created. Upload audio or start with Cover Artwork.`,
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
      setNewAudioFiles([]);
      setNewAutoSeedStarterWorkflow(true);
      if (created?.id) {
        setSelectedReleaseId(created.id);
        setActiveReleaseId(created.id);
      }
    } catch (err: any) {
      onNotify(err.message || "Failed to create release", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Deliverable Commissioning ---
  const handleRequestDeliverable = async (item: ArtistReleasePlan["deliverables"][number]) => {
    if (!selectedRelease) return;
    if (item.isCoverMilestone) {
      if (setArtworkLaunchIntent && selectedRelease) {
        setArtworkLaunchIntent({ releaseId: selectedRelease.id, purpose: "cover_artwork" });
      }
      onNavigateSection?.("artwork");
      return;
    }
    if (!item.unlocked) {
      onNotify(
        item.lockReason || "Upload or approve Cover Artwork first to unlock visual rollout production.",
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

      onNotify(`Commissioned "${item.title}" with KeedoHub Studio.`, "success");
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to request deliverable", "error");
    } finally {
      setRequestingKey(null);
    }
  };

  // --- Safe Lifecycle Handlers (Delete / Cancel / Archive) ---
  const handleSafeDeleteAttempt = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    setLifecycleErrorNote(null);
    try {
      await deleteRelease(selectedRelease.id);
      setLifecycleModalMode(null);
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
      onNotify(`Release "${selectedRelease.title}" and active production requests cancelled.`, "info");
      await loadReleasePlanAndStrategy();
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
      onNotify(
        `Release "${selectedRelease.title}" archived. Production, delivery, and billing records remain preserved.`,
        "info"
      );
    } catch (err: any) {
      onNotify(err?.message || "Failed to archive release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleSaveBlueprintAndToolkit = async (forceRefresh = false) => {
    if (!activeWorkspace?.id || !selectedRelease?.id) return;
    setBlueprintSaving(true);
    try {
      const res = await api.releases.saveBlueprint(activeWorkspace.id, selectedRelease.id, {
        forceRefresh,
        blueprint: forceRefresh
          ? undefined
          : {
              summary: bpSummary.trim(),
              positioning: bpPositioning.trim(),
              targetAudience: bpAudience.trim(),
              hooks: bpHooks
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
              stageFocus: {
                ...(selectedRelease.releaseBlueprint?.stageFocus ||
                  releasePlan?.releaseBlueprint?.stageFocus || {
                    foundation: "",
                    pre_release: "",
                    release_day: "",
                    post_release: "",
                  }),
                foundation: bpStageFocus.trim(),
              },
            },
        visualDirectionOverride: {
          visualMood: dirVisualMood.trim(),
          preferredImagery: dirPreferredImagery.trim(),
          typographyCharacter: dirTypography.trim(),
          directionNotes: dirNotes.trim(),
        },
        smartLinks: {
          spotify: smartSpotify.trim(),
          appleMusic: smartApple.trim(),
          audiomack: smartAudiomack.trim(),
          boomplay: smartBoomplay.trim(),
          youtube: smartYoutube.trim(),
          presave: smartPresave.trim(),
        },
        publicEnabled: releasePublicEnabled,
        publicSlug: releasePublicSlug.trim() || undefined,
      });
      await refreshWorkspace();
      if (forceRefresh && res.releaseBlueprint) {
        setBpSummary(res.releaseBlueprint.summary || "");
        setBpPositioning(res.releaseBlueprint.positioning || "");
        setBpAudience(res.releaseBlueprint.targetAudience || "");
        setBpHooks((res.releaseBlueprint.hooks || []).join("\n"));
        setBpStageFocus(
          typeof res.releaseBlueprint.stageFocus === "string"
            ? res.releaseBlueprint.stageFocus
            : res.releaseBlueprint.stageFocus?.foundation || ""
        );
      }
      await loadReleasePlanAndStrategy();
      onNotify(
        forceRefresh
          ? "Release Blueprint refreshed from current release metadata and track context."
          : "Release Blueprint, Creative Direction, and Smart Links saved.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Failed to save release blueprint", "error");
    } finally {
      setBlueprintSaving(false);
    }
  };

  // --- Inline Review & Lifecycle Edits ---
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
      onNotify("Cover Artwork approved. Visual rollout production unlocked.", "success");
      await refreshWorkspace();
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to approve cover artwork", "error");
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
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to submit revision", "error");
    } finally {
      setIsReviewActionBusy(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRelease || !rescheduleDate) return;
    setIsUpdatingLifecycle(true);
    try {
      await rescheduleRelease(selectedRelease.id, rescheduleDate);
      setShowRescheduleForm(false);
      onNotify(`Release date updated to ${rescheduleDate}.`, "success");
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
      setShowPostponeForm(false);
      setPostponeReason("");
      onNotify(`Release "${selectedRelease.title}" marked as postponed.`, "info");
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to postpone release", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const handleResumeRelease = async () => {
    if (!selectedRelease) return;
    setIsUpdatingLifecycle(true);
    try {
      await updateRelease(selectedRelease.id, { status: "planning", postponedReason: "" } as any);
      onNotify(`Release "${selectedRelease.title}" resumed.`, "success");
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
      setShowEditForm(false);
      onNotify(`Release "${editTitle.trim()}" updated.`, "success");
      await loadReleasePlanAndStrategy();
    } catch (err: any) {
      onNotify(err.message || "Failed to update release details", "error");
    } finally {
      setIsUpdatingLifecycle(false);
    }
  };

  const filteredReleases = visibleReleases.filter(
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
        return { label: "Optional", cls: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]" };
    }
  };

  const isPlanSwitching = Boolean(selectedRelease && releasePlan?.releaseId !== selectedRelease.id);
  const showDelayedPlanSkeleton = useDelayedLoading(isLoadingPlan && (!releasePlan || isPlanSwitching), 90);
  const showPlanSkeleton =
    (isLoadingPlan && isPlanSwitching) || showDelayedPlanSkeleton || (isLoadingWorkspace && visibleReleases.length === 0);
  const activeReleasePlan = isPlanSwitching ? null : releasePlan;

  const activeCoverUrl = activeReleasePlan?.coverMilestone?.coverUrl || selectedRelease?.coverUrl || "";
  const coverUnlocked = activeReleasePlan?.coverMilestone?.coverUnlocked ?? Boolean(activeCoverUrl);
  const coverInActiveCommission = Boolean(
    activeReleasePlan?.coverMilestone?.status &&
      ["requested", "in_production", "awaiting_review", "revision_requested"].includes(
        activeReleasePlan.coverMilestone.status
      )
  );

  const completedCount = activeReleasePlan ? activeReleasePlan.stats.delivered + activeReleasePlan.stats.approved : 0;
  const totalCount = activeReleasePlan?.stats.total || 0;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const deliverablesByStage = useMemo(() => {
    const items = activeReleasePlan?.deliverables || [];
    return STAGE_META.map((stage) => ({
      ...stage,
      items: items.filter((d) => (d.stage || "pre_release") === stage.id),
    })).filter((g) => activeStageFilter === "all" || g.id === activeStageFilter);
  }, [activeReleasePlan?.deliverables, activeStageFilter]);

  // Grounded Creative Toolkit outputs + QR code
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
  const qrTargetUrl =
    releasePublicEnabled
      ? publicShareUrl
      : smartPresave || smartSpotify || smartApple || publicShareUrl;
  const qrSvgString = useMemo(
    () => buildQrSvgString(qrTargetUrl, { size: 170 }),
    [qrTargetUrl]
  );
  const qrDataUri = useMemo(
    () => `data:image/svg+xml;utf8,${encodeURIComponent(qrSvgString)}`,
    [qrSvgString]
  );

  const pressSnippetText = selectedRelease
    ? `${selectedRelease.artistName} — "${selectedRelease.title}" (${selectedRelease.releaseType || "Single"} · ${
        selectedRelease.genre || "Independent"
      })\nRelease Date: ${selectedRelease.releaseDate || "TBA"}\n${
        selectedRelease.songStory ? `\nStory: ${selectedRelease.songStory}\n` : ""
      }${bpPositioning ? `Angle: ${bpPositioning}\n` : ""}${
        qrTargetUrl ? `Listen / Pre-Save: ${qrTargetUrl}` : ""
      }`.trim()
    : "";

  const generatedHooks = useMemo(() => {
    if (!selectedRelease) return [];
    const baseHooks = bpHooks
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (baseHooks.length > 0) return baseHooks;
    const genreLabel = selectedRelease.genre || "new music";
    return [
      `"${selectedRelease.title}" (${selectedRelease.releaseType}) arrives ${selectedRelease.releaseDate || "soon"} — built from honest late-night studio sessions.`,
      `First preview of "${selectedRelease.title}": hear the ${genreLabel.toLowerCase()} core before drop day.`,
      selectedRelease.songStory
        ? `Why "${selectedRelease.title}" exists: ${selectedRelease.songStory.slice(0, 110)}`
        : `Behind "${selectedRelease.title}" — story, tracklist, and listening routes now live.`,
    ];
  }, [selectedRelease, bpHooks]);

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

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase mb-1">
            <span className="h-[1px] w-4 bg-[var(--accent-color)]" />
            <span>Artist Release Launch Room</span>
          </div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-[var(--bento-text)]">
            Release Launch Room
          </h1>
          <p className="text-xs md:text-sm text-[var(--bento-muted)]">
            Coordinate release assets, rollout stages, per-release creative direction, growth experiments, and public smart links in one workspace.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsNewReleaseModalOpen(true)}
          className="bg-theme-accent inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap min-h-[40px] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Release</span>
        </button>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* Left Column: Releases List */}
        <div className="lg:col-span-1 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-[var(--bento-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search releases..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] pl-9 pr-4 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          {isLoadingWorkspace && visibleReleases.length === 0 ? (
            <ReleasesListGridSkeleton count={4} />
          ) : filteredReleases.length === 0 ? (
            <div className="bento-card border-dashed p-6 sm:p-8 text-center space-y-3">
              <Music className="w-8 h-8 text-[var(--bento-subtle)] mx-auto" />
              <p className="text-xs text-[var(--bento-muted)]">No active releases yet.</p>
              <button
                type="button"
                onClick={() => setIsNewReleaseModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Release</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
              {filteredReleases.map((release) => {
                const isSelected = selectedRelease?.id === release.id;
                const singleSpan = filteredReleases.length === 1 ? "col-span-2 lg:col-span-1" : "";
                const tracksLen = Array.isArray(release.tracks)
                  ? release.tracks.length
                  : release.masterAudioAssetId || release.audioAssetId
                  ? 1
                  : 0;
                return (
                  <div
                    key={release.id}
                    onClick={() => {
                      setSelectedReleaseId(release.id);
                      setActiveReleaseId(release.id);
                    }}
                    className={`group relative rounded-2xl border p-2.5 sm:p-3.5 transition-all cursor-pointer min-w-0 ${singleSpan} ${
                      isSelected
                        ? "border-[var(--accent-border)] bg-[var(--accent-light)] shadow-sm"
                        : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)]"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
                      <div className="relative w-full aspect-square sm:w-14 sm:h-14 sm:aspect-auto rounded-xl bg-[#23232A] overflow-hidden shrink-0 border border-[var(--bento-border)]">
                        <ProgressiveArtworkImage src={release.coverUrl} alt={release.title} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <h3 className="text-xs font-bold text-[var(--bento-text)] truncate">{release.title}</h3>
                          <span className="rounded-md px-1.5 py-0.5 text-[9px] font-mono font-bold bg-[var(--bento-elevated)] text-[var(--bento-muted)] border border-[var(--bento-border)] capitalize shrink-0">
                            {String(release.status || "planning").replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--bento-muted)] truncate">
                          {release.releaseType || "Single"} · {tracksLen} track{tracksLen === 1 ? "" : "s"}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] text-[var(--bento-subtle)]">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span>{release.releaseDate || "Date TBA"}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 2 Columns: Release Command Center */}
        <div className="lg:col-span-2 space-y-5">
          {selectedRelease ? (
            <div className="space-y-5">
              {/* 1. Release Header & Dual Cover Route */}
              <div className="bento-card p-4 sm:p-6 space-y-5 relative overflow-hidden">
                <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 items-start">
                  {/* Canonical Thumbnail / #23232A Placeholder */}
                  <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl bg-[#23232A] border border-[var(--bento-border)] overflow-hidden shrink-0 shadow-sm">
                    <ProgressiveArtworkImage
                      src={activeCoverUrl}
                      alt={selectedRelease.title}
                      fallback={
                        <div className="flex flex-col items-center justify-center p-3 text-center text-zinc-400">
                          <Disc3 className="w-8 h-8 mb-1 opacity-80" />
                          <span className="text-[9px] font-mono uppercase tracking-wider">Cover Pending</span>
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
                        {selectedRelease.genre || "Genre Pending"}
                      </span>
                      <span className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {selectedRelease.releaseDate || "TBA"}
                        {activeReleasePlan?.daysUntilRelease !== null && activeReleasePlan?.daysUntilRelease !== undefined
                          ? ` (${
                              activeReleasePlan.daysUntilRelease >= 0
                                ? `T-${activeReleasePlan.daysUntilRelease}d`
                                : `T+${Math.abs(activeReleasePlan.daysUntilRelease)}d`
                            })`
                          : ""}
                      </span>
                      <span className="rounded-md bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2 py-0.5 font-bold text-[var(--bento-text)] capitalize">
                        {String(selectedRelease.status || "planning").replace(/_/g, " ")}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-xl md:text-2xl font-bold text-[var(--bento-text)]">
                        {selectedRelease.title}
                      </h2>
                      <p className="text-xs text-[var(--bento-muted)]">
                        By <span className="text-[var(--bento-text)] font-medium">{selectedRelease.artistName}</span>
                        {selectedRelease.featuredArtists?.length
                          ? ` ft. ${selectedRelease.featuredArtists.join(", ")}`
                          : ""}
                        {` · ${releaseTracks.length} track${releaseTracks.length === 1 ? "" : "s"}`}
                      </p>
                    </div>

                    {/* Dual Cover Art Actions */}
                    {selectedRelease.status !== "cancelled" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={coverUploading}
                          onClick={() => coverInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                          <span>
                            {coverUploading
                              ? "Inspecting & Uploading..."
                              : activeCoverUrl
                              ? "Replace My Cover Art"
                              : "Upload My Cover Art"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onNavigateSection("artwork")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                        >
                          <Palette className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                          <span>Illustrated Artwork Studio</span>
                        </button>

                        {coverInActiveCommission ? (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              Cover Commission: {activeReleasePlan?.coverMilestone?.status.replace(/_/g, " ")}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (setArtworkLaunchIntent && selectedRelease) {
                                setArtworkLaunchIntent({ releaseId: selectedRelease.id, purpose: "cover_artwork" });
                              }
                              onNavigateSection?.("artwork");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Develop Cover Artwork in Studio</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Cover Quality Inspection Info & Advisory Warnings */}
                    {selectedRelease.coverMetadata && (
                      <p className="text-[11px] font-mono text-[var(--bento-subtle)]">
                        Cover File: {selectedRelease.coverMetadata.width}×{selectedRelease.coverMetadata.height}px ·{" "}
                        {(selectedRelease.coverMetadata.mimeType || "image").replace(/^image\//i, "").toUpperCase()} · Ratio{" "}
                        {selectedRelease.coverMetadata.aspectRatio}
                      </p>
                    )}
                    {coverError && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                        {coverError}
                      </div>
                    )}
                    {coverWarnings.length > 0 && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1">
                        {coverWarnings.map((w, idx) => (
                          <p key={idx} className="text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{w}</span>
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Release Lifecycle Toolbar */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {selectedRelease.status !== "cancelled" && (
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
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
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
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Reschedule</span>
                          </button>
                          {selectedRelease.status === "postponed" ? (
                            <button
                              type="button"
                              onClick={handleResumeRelease}
                              disabled={isUpdatingLifecycle}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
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
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                            >
                              <PauseCircle className="w-3 h-3" />
                              <span>Postpone</span>
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setLifecycleErrorNote(null);
                          setLifecycleModalMode("remove");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        <Archive className="w-3 h-3" />
                        <span>Archive / Delete</span>
                      </button>
                    </div>
                  </div>
                </div>

                <ReleaseLaunchRoom
                  workspaceId={activeWorkspace?.id || ""}
                  release={selectedRelease}
                  plan={activeReleasePlan}
                  onNotify={onNotify}
                  onNavigateSection={onNavigateSection}
                  onRefresh={refreshWorkspace}
                />

                {/* Recommended Next Action Strip */}
                {(activeReleasePlan?.releaseBlueprint?.recommendedNextAction || releasePlan?.releaseBlueprint?.recommendedNextAction) && (
                  <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-mono text-[10px] uppercase tracking-wider font-bold text-[var(--accent-pill-text)] mr-2">
                        Recommended Next
                      </span>
                      <span className="font-semibold text-[var(--bento-text)]">
                        {activeReleasePlan?.releaseBlueprint?.recommendedNextAction || releasePlan?.releaseBlueprint?.recommendedNextAction}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--bento-muted)]">
                      Readiness: {pct}% ({completedCount}/{totalCount} deliverables)
                    </span>
                  </div>
                )}

                {/* Inline Edit / Reschedule / Postpone Forms */}
                {showEditForm && (
                  <form onSubmit={handleEditSubmit} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2.5">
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
                      placeholder="Release story and creative narrative"
                      className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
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
                        className="bg-theme-accent rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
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
                      className="bg-theme-accent rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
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
                      className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      Confirm Postpone
                    </button>
                  </div>
                )}

                {/* Safe Differentiated Remove / Cancel / Archive Modal Drawer */}
                {lifecycleModalMode && (
                  <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
                    <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
                      {lifecycleModalMode === "requires_cancellation"
                        ? "Active Studio Production Exists"
                        : lifecycleModalMode === "archive_only"
                        ? "Archive Release Safely"
                        : `Remove or Archive "${selectedRelease.title}"`}
                    </p>
                    <p className="text-xs text-rose-800/90 dark:text-rose-200/90">
                      {lifecycleErrorNote ||
                        "Draft releases with no studio activity can be deleted directly. Completed or active releases should be cancelled or archived to preserve production and billing records."}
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
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                      >
                        Archive Release
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Client Cover Proof Review Box */}
                {coverJob &&
                  (activeReleasePlan?.coverMilestone?.status === "awaiting_review" ||
                    activeReleasePlan?.coverMilestone?.status === "revision_requested") && (
                    <div className="rounded-2xl border border-purple-500/30 bg-purple-500/5 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[var(--bento-text)]">
                            Studio Cover Proof Ready for Review
                          </p>
                          {coverJob.clientVisibleNotes && (
                            <p className="text-[11px] text-[var(--bento-muted)]">{coverJob.clientVisibleNotes}</p>
                          )}
                        </div>
                        {activeReleasePlan?.coverMilestone?.status === "awaiting_review" && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleApproveCover}
                              disabled={isReviewActionBusy}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Approve Cover</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowRevisionInput((v) => !v)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Request Revision</span>
                            </button>
                          </div>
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
                              <p className="text-[11px] font-bold text-[var(--bento-text)] truncate">{v.title}</p>
                              <p className="text-[10px] text-[var(--bento-muted)]">v{v.versionNumber}</p>
                            </div>
                          ))
                        )}
                      </div>

                      {showRevisionInput && activeReleasePlan.coverMilestone.status === "awaiting_review" && (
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
                            disabled={isReviewActionBusy}
                            className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            Submit Revision
                          </button>
                        </div>
                      )}
                    </div>
                  )}
              </div>

              {/* 2. Music Tracks & Private Authenticated Playback */}
              <div className="bento-card p-4 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileAudio className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--bento-muted)]">
                        Release Music &amp; Private Audio Vault
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 py-0.5 text-[10px] font-mono text-[var(--bento-subtle)]">
                        <Lock className="w-2.5 h-2.5" /> Private Signed Playback
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)] mt-1">
                      {releaseTracks.length > 0
                        ? `${releaseTracks.length} Track${releaseTracks.length > 1 ? "s" : ""} Attached`
                        : "Add Your Music Tracks"}
                    </h3>
                  </div>

                  {selectedRelease.status !== "cancelled" && (
                    <button
                      type="button"
                      disabled={audioUploading}
                      onClick={() => audioFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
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
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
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
                  <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-[var(--bento-muted)]">
                      No audio tracks attached yet. Upload a single or multi-track EP/album selection (.mp3, .wav, .flac, .m4a, .aac) for private team listening and direct studio brief attachment. Master audio is never shared publicly.
                    </p>
                  </div>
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
                                    className="rounded-lg bg-theme-accent px-2.5 py-1 text-[11px] font-bold cursor-pointer"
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
                                  <p className="text-xs font-bold text-[var(--bento-text)] truncate">{track.title}</p>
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
                                    title="Rename track"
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
                                      setConfirmRemoveTrackId((cur) => (cur === track.id ? null : track.id))
                                    }
                                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-600 dark:text-rose-300 cursor-pointer"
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
                              <p className="text-[10px] text-[var(--bento-subtle)]">
                                Private workspace stream active with byte-range seek support.
                              </p>
                            </div>
                          )}

                          {confirmRemoveTrackId === track.id && (
                            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-rose-800 dark:text-rose-200">
                                Remove "{track.title}" from this release?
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

              {/* 3. Staged Release Rollout Deliverables */}
              <div className="bento-card p-4 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <Layers className="w-5 h-5 text-[var(--accent-pill-text)]" />
                      <span>Release Rollout Deliverables</span>
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Tailored by stage—commission only the pieces this release genuinely needs.
                    </p>
                  </div>

                  {/* Stage Filter */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveStageFilter("all")}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        activeStageFilter === "all"
                          ? "bg-theme-accent"
                          : "bg-[var(--bento-bg)] border border-[var(--bento-border)] text-[var(--bento-muted)]"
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
                            ? "bg-theme-accent"
                            : "bg-[var(--bento-bg)] border border-[var(--bento-border)] text-[var(--bento-muted)]"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {showPlanSkeleton ? (
                  <DeliverablesGridSkeleton count={4} />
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
                              <p className="text-[11px] text-[var(--bento-subtle)]">{stageGroup.subtitle}</p>
                            </div>
                            <span className="text-[10px] font-mono text-[var(--bento-subtle)]">
                              {stageGroup.items.length} item{stageGroup.items.length === 1 ? "" : "s"}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {stageGroup.items.map((item) => {
                              const badge = formatDeliverableStatus(item.status);
                              const isLocked = !item.unlocked;
                              const isBusy = requestingKey === item.key;
                              const previewAsset = item.deliveredAssets?.[0];
                              const previewImgUrl =
                                (previewAsset &&
                                  ((previewAsset.metadata?.previewUrl as string | undefined) || previewAsset.url)) ||
                                (item.isCoverMilestone ? activeCoverUrl : "");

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
                                        {isLocked && <Lock className="w-3 h-3 text-[var(--bento-subtle)] shrink-0" />}
                                        <h5 className="text-xs font-bold text-[var(--bento-text)] truncate">{item.title}</h5>
                                      </div>
                                      <p className="text-[10px] text-[var(--bento-subtle)] mt-0.5">
                                        {item.offsetLabel} · {item.format} ·{" "}
                                        {item.includedByTier ? "Included in Plan" : "Available on Request"}
                                      </p>
                                    </div>
                                    <span
                                      className={`rounded-md px-2 py-0.5 text-[9px] font-mono font-bold border shrink-0 ${badge.cls}`}
                                    >
                                      {badge.label}
                                    </span>
                                  </div>

                                  <div className="space-y-1 text-[11px] text-[var(--bento-muted)]">
                                    {item.description && <p className="text-[var(--bento-text)]">{item.description}</p>}
                                    <p>{isLocked && item.lockReason ? item.lockReason : item.whyItMatters || item.rationale}</p>
                                  </div>

                                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
                                    <span className="text-[10px] text-[var(--bento-subtle)] truncate">
                                      {item.recommendedForRelease ? "Recommended for this drop" : item.entitlementNote}
                                    </span>
                                    {item.status === "delivered" ? (
                                      <button
                                        type="button"
                                        onClick={() => onNavigateSection?.("library")}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-300 cursor-pointer shrink-0"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>Library</span>
                                      </button>
                                    ) : item.status === "in_production" ||
                                      item.status === "requested" ||
                                      item.status === "awaiting_review" ||
                                      item.status === "revision_requested" ||
                                      item.status === "approved" ? (
                                      <button
                                        type="button"
                                        onClick={() => onNavigateSection?.("requests")}
                                        className="inline-flex items-center rounded-lg bg-[var(--bento-elevated)] px-2.5 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0"
                                      >
                                        Track Job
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
                                        {isBusy ? "Requesting..." : isLocked ? "Cover Needed" : "Commission"}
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

              {/* 4. Contextual Disclosure: Release Creative Direction & Editable Blueprint */}
              <div className="bento-card p-4 sm:p-6 space-y-4">
                <button
                  type="button"
                  onClick={() => setShowDirectionPanel((v) => !v)}
                  className="w-full flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span>Release Blueprint &amp; Per-Release Creative Direction</span>
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Inspect, refine, or refresh your release positioning and visual direction independently from Artist DNA.
                    </p>
                  </div>
                  {showDirectionPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showDirectionPanel && (
                  <div className="space-y-4 pt-3 border-t border-[var(--bento-border)]">
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 text-[11px] text-[var(--bento-muted)]">
                      {releasePlan?.releaseBlueprint?.honestDisclosure ||
                        "KeedoHub grounds this blueprint in your release metadata, song story, track count, and artist preferences—without automated acoustic DSP audio analysis."}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                          Release Blueprint Summary
                        </label>
                        <textarea
                          rows={2}
                          value={bpSummary}
                          onChange={(e) => setBpSummary(e.target.value)}
                          className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                          Positioning &amp; Narrative Angle
                        </label>
                        <textarea
                          rows={2}
                          value={bpPositioning}
                          onChange={(e) => setBpPositioning(e.target.value)}
                          className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                          Target Listeners / Scene
                        </label>
                        <input
                          type="text"
                          value={bpAudience}
                          onChange={(e) => setBpAudience(e.target.value)}
                          className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                          Stage Focus
                        </label>
                        <input
                          type="text"
                          value={bpStageFocus}
                          onChange={(e) => setBpStageFocus(e.target.value)}
                          className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-[11px] space-y-0.5">
                        <p className="font-bold text-[var(--bento-text)]">
                          Artist DNA Visual Baseline{" "}
                          <span className="font-normal text-[var(--bento-muted)]">
                            (inherited unless overridden below)
                          </span>
                        </p>
                        <p className="text-[var(--bento-muted)]">
                          Mood: {artistDNA?.creativeDirection?.visualMood || "Not set"} · Imagery:{" "}
                          {artistDNA?.creativeDirection?.preferredImagery || "Not set"} · Type:{" "}
                          {artistDNA?.creativeDirection?.typographyCharacter || "Not set"}
                        </p>
                      </div>
                      {onNavigateSection && (
                        <button
                          type="button"
                          onClick={() => onNavigateSection("profile")}
                          className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer shrink-0"
                        >
                          Edit Artist DNA
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[var(--bento-border)]">
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                          Release Visual Mood Override
                        </label>
                        <input
                          type="text"
                          value={dirVisualMood}
                          onChange={(e) => setDirVisualMood(e.target.value)}
                          placeholder="Inherit Artist DNA or set release mood"
                          className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                          Preferred Imagery
                        </label>
                        <input
                          type="text"
                          value={dirPreferredImagery}
                          onChange={(e) => setDirPreferredImagery(e.target.value)}
                          placeholder="Specific imagery for this release"
                          className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                          Typography Character
                        </label>
                        <input
                          type="text"
                          value={dirTypography}
                          onChange={(e) => setDirTypography(e.target.value)}
                          placeholder="e.g. Clean Grotesk Display"
                          className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                    </div>

                    {aiRecommendations && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {aiRecommendations.creativeAngles.map((ang, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 space-y-1"
                          >
                            <span className="text-[10px] font-bold text-[var(--accent-pill-text)] uppercase">
                              {ang.stage}
                            </span>
                            <p className="text-[11px] text-[var(--bento-text)]">{ang.angle}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={blueprintSaving}
                        onClick={() => void handleSaveBlueprintAndToolkit(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh from Release Context</span>
                      </button>
                      <button
                        type="button"
                        disabled={blueprintSaving}
                        onClick={() => void handleSaveBlueprintAndToolkit(false)}
                        className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        <span>{blueprintSaving ? "Saving..." : "Save Blueprint & Direction"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Contextual Disclosure: Promotion Toolkit, Smart Links, SVG QR & Public Page */}
              <div className="bento-card p-4 sm:p-6 space-y-4">
                <button
                  type="button"
                  onClick={() => setShowToolkitPanel((v) => !v)}
                  className="w-full flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <span>Promo Toolkit, Smart Links, QR Code &amp; Public Share Page</span>
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Copy hooks and press snippets, configure DSP links, generate a QR code, and optionally publish /r/{resolvedReleaseSlug}.
                    </p>
                  </div>
                  {showToolkitPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showToolkitPanel && (
                  <div className="space-y-4 pt-3 border-t border-[var(--bento-border)]">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Left 2 cols: Hooks + Smart Links */}
                      <div className="md:col-span-2 space-y-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[var(--bento-text)]">
                              Launch Captions &amp; Promo Hooks
                            </span>
                            <div className="flex flex-wrap items-center gap-3">
                              {activeWorkspace?.id && (
                                <button
                                  type="button"
                                  disabled={blueprintSaving}
                                  onClick={async () => {
                                    if (!activeWorkspace?.id || !selectedRelease?.id) return;
                                    setBlueprintSaving(true);
                                    try {
                                      const res = await api.releases.createEditorialDraft(
                                        activeWorkspace.id,
                                        selectedRelease.id
                                      );
                                      onNotify(res.message, "success");
                                    } catch (err: any) {
                                      onNotify(
                                        err?.message || "Add cover art or song story first to draft a spotlight.",
                                        "error"
                                      );
                                    } finally {
                                      setBlueprintSaving(false);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50"
                                >
                                  <FileText className="w-3 h-3 text-[var(--accent-pill-text)]" />
                                  <span>Save KH Culture Draft</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(pressSnippetText);
                                  onNotify("Press snippet copied.", "success");
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-pill-text)] cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copy Press Snippet</span>
                              </button>
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            {generatedHooks.map((hook, i) => (
                              <div
                                key={i}
                                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[var(--bento-text)]"
                              >
                                <span>{hook}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(hook);
                                    onNotify("Caption hook copied.", "success");
                                  }}
                                  className="text-[10px] font-bold text-[var(--bento-subtle)] hover:text-[var(--bento-text)] shrink-0 cursor-pointer"
                                >
                                  Copy
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                          <input
                            type="text"
                            value={smartSpotify}
                            onChange={(e) => setSmartSpotify(e.target.value)}
                            placeholder="Spotify Track / Album URL"
                            className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                          />
                          <input
                            type="text"
                            value={smartApple}
                            onChange={(e) => setSmartApple(e.target.value)}
                            placeholder="Apple Music URL"
                            className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                          />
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
                            value={smartYoutube}
                            onChange={(e) => setSmartYoutube(e.target.value)}
                            placeholder="YouTube Video / Audio URL"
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
                                setReleasePublicSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))
                              }
                              placeholder={resolvedReleaseSlug}
                              className="w-36 rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-mono text-[var(--bento-text)]"
                            />
                            {releasePublicEnabled && (
                              <a
                                href={`/r/${resolvedReleaseSlug}`}
                                className="text-[11px] font-bold text-[var(--accent-pill-text)] underline"
                              >
                                Preview
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right col: Instant SVG QR Code */}
                      <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex flex-col items-center justify-between text-center space-y-3">
                        <div className="rounded-xl bg-white p-2 border border-zinc-200 w-[186px] h-[186px] flex items-center justify-center">
                          <img
                            src={qrDataUri}
                            alt={`QR code for ${selectedRelease.title}`}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="space-y-1">
                          <p className="text-[11px] font-bold text-[var(--bento-text)]">Release Smart-Link QR</p>
                          <p className="text-[10px] text-[var(--bento-subtle)] break-all line-clamp-2">{qrTargetUrl}</p>
                        </div>
                        <button
                          type="button"
                          onClick={downloadQrSvg}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download QR SVG</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={blueprintSaving}
                        onClick={() => void handleSaveBlueprintAndToolkit(false)}
                        className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        <span>{blueprintSaving ? "Saving..." : "Save Smart Links & Public Settings"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 5.5 Release Growth Plan & A/B Experiments */}
              {activeWorkspace?.id && (
                <ReleaseGrowthPlanPanel
                  workspaceId={activeWorkspace.id}
                  release={selectedRelease}
                  onNotify={onNotify}
                  onSaved={refreshWorkspace}
                />
              )}

              {/* 6. Contextual Optional Documents Shortcut */}
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <FileText className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
                  <p className="text-xs text-[var(--bento-muted)]">
                    Need optional documents for collaborators or press? Open{" "}
                    <span className="font-bold text-[var(--bento-text)]">Documents Hub</span> for Release One-Sheets, Electronic Press Kits (EPK), and Split Sheets—never required to plan or drop music.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.("documents")}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer shrink-0"
                >
                  <span>Open Documents</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : isLoadingWorkspace ? (
            <div className="bento-card p-6">
              <DeliverablesGridSkeleton count={4} />
            </div>
          ) : (
            <div className="bento-card p-10 text-center space-y-4">
              <Disc3 className="w-12 h-12 text-[var(--bento-subtle)] mx-auto" />
              <h3 className="text-lg font-bold text-[var(--bento-text)]">Select or Create a Release</h3>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                Register your Single, EP, Album, or Mixtape—upload your audio tracks and either upload or commission cover art whenever you&apos;re ready.
              </p>
              <button
                type="button"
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
          <div className="relative w-full max-w-3xl rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 md:p-8 shadow-2xl space-y-5 my-8">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                  New Release Dossier
                </span>
                <h2 className="text-xl md:text-2xl font-bold text-[var(--bento-text)]">Create New Release</h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Start planning immediately—artwork can be uploaded or commissioned after creation.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsNewReleaseModalOpen(false)}
                className="rounded-xl p-2 text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRelease} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Release Title *</label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Midnight Waves"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-sm text-[var(--bento-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Primary Artist Name *</label>
                  <input
                    type="text"
                    required
                    value={newArtist}
                    onChange={(e) => setNewArtist(e.target.value)}
                    placeholder="e.g. KAYDO"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-4 py-2.5 text-sm text-[var(--bento-text)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Release Type *</label>
                  <select
                    value={newReleaseType}
                    onChange={(e) => setNewReleaseType(e.target.value)}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)]"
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
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Target Release Date *</label>
                  <input
                    type="date"
                    required
                    value={newReleaseDate}
                    onChange={(e) => setNewReleaseDate(e.target.value)}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">Genre *</label>
                  <input
                    type="text"
                    required
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    placeholder="e.g. Afrobeats, Alté"
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  type="text"
                  value={newFeaturedArtists}
                  onChange={(e) => setNewFeaturedArtists(e.target.value)}
                  placeholder="Featured artists (comma-separated)"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={newProducer}
                  onChange={(e) => setNewProducer(e.target.value)}
                  placeholder="Producer(s)"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={newSongwriter}
                  onChange={(e) => setNewSongwriter(e.target.value)}
                  placeholder="Songwriter(s)"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <textarea
                  rows={2}
                  value={newSongStory}
                  onChange={(e) => setNewSongStory(e.target.value)}
                  placeholder="Song story, inspiration, or campaign narrative..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <textarea
                  rows={2}
                  value={newLyrics}
                  onChange={(e) => setNewLyrics(e.target.value)}
                  placeholder="Key lyrics or chorus hook excerpt (optional)..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>

              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      Upload Audio Track(s) (Recommended)
                    </p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Select one track for Singles or multiple tracks for EPs &amp; Albums. Stored privately inside your workspace.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{newAudioFiles.length > 0 ? `${newAudioFiles.length} selected` : "Select Audio"}</span>
                    <input
                      type="file"
                      multiple
                      accept=".mp3,.wav,.flac,.m4a,.aac,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/aac"
                      className="hidden"
                      onChange={(e) => {
                        const list = Array.from(e.target.files || []);
                        for (const f of list) {
                          const err = validateClientAudioFile(f);
                          if (err) {
                            onNotify(err, "error");
                            return;
                          }
                        }
                        setNewAudioFiles(list);
                      }}
                    />
                  </label>
                </div>
                {newAudioFiles.length > 0 && (
                  <div className="space-y-1 text-xs text-[var(--bento-text)]">
                    {newAudioFiles.map((f, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-lg bg-[var(--bento-card)] px-3 py-1">
                        <span className="truncate">
                          {idx + 1}. {f.name} ({formatAudioBytes(f.size)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 text-xs text-[var(--bento-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAutoSeedStarterWorkflow}
                  onChange={(e) => setNewAutoSeedStarterWorkflow(e.target.checked)}
                  className="mt-0.5 rounded border-[var(--bento-border)]"
                />
                <div className="space-y-0.5">
                  <span className="font-bold block">
                    Auto-generate rollout timeline &amp; starter promo drafts
                  </span>
                  <span className="text-[11px] text-[var(--bento-muted)] block">
                    Creates 5 release-date-anchored milestones (T-21 to T+7) and 3 editable promo drafts in your Content Engine.
                  </span>
                </div>
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--bento-border)]">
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
                  className="bg-theme-accent rounded-xl px-6 py-2.5 text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? "Creating..." : "Create Release"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
