import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Disc3,
  Download,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Lock,
  Music,
  Palette,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  ArtistArtworkBrief,
  ArtistArtworkProject,
  ArtistArtworkQuotaSummary,
  ArtistArtworkRevision,
  ArtistArtworkTypographyConfig,
  ArtworkAspectRatio,
  ArtworkProviderCapabilities,
  ArtworkPurpose,
  IllustratedVisualDirection,
} from "../../types";
import {
  ARTWORK_PURPOSES,
  CURATED_COLOR_ATMOSPHERES,
  CURATED_MOOD_PRESETS,
  DirectionArtworkPreview,
  REFINEMENT_QUICK_ACTIONS,
} from "./artworkCatalog";

type StudioStepKey = "purpose" | "direction" | "brief" | "refine" | "deliver";

const STEPS: Array<{ key: StudioStepKey; num: string; label: string }> = [
  { key: "purpose", num: "01", label: "Purpose" },
  { key: "direction", num: "02", label: "Direction" },
  { key: "brief", num: "03", label: "Creative Brief" },
  { key: "refine", num: "04", label: "Develop & Refine" },
  { key: "deliver", num: "05", label: "Approve & Deliver" },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AuthenticatedArtworkImage({
  fileUrl,
  alt,
  className,
}: {
  fileUrl: string;
  alt: string;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);
    setObjectUrl(null);

    if (!fileUrl) return;
    api.artistArtwork
      .fetchAuthorizedImageBlobUrl(fileUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setObjectUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [fileUrl]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-black/50 text-xs text-[var(--bento-muted)] p-4 text-center ${
          className || ""
        }`}
      >
        <ImageIcon className="w-6 h-6 mb-1.5 opacity-60" />
        <span>Artwork preview unavailable</span>
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-black/40 text-xs text-[var(--bento-subtle)] ${
          className || ""
        }`}
      >
        Loading artwork...
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}

export function ArtistArtworkStudio({
  onNotify,
  onNavigateSection,
  initialReleaseId,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
  initialReleaseId?: string;
}) {
  const { activeWorkspace } = useAuth();
  const {
    activeRelease,
    refreshWorkspace,
    artworkLaunchIntent,
    setArtworkLaunchIntent,
    submitStudioRequest,
  } = useWorkspace();
  const workspaceId = activeWorkspace?.id || "";

  const [loading, setLoading] = useState(true);
  const [studioEnabled, setStudioEnabled] = useState(true);
  const [allowReferenceUpload, setAllowReferenceUpload] = useState(true);
  const [allowFreeTierGeneration, setAllowFreeTierGeneration] = useState(true);
  const [maxRefUploadsPerProject, setMaxRefUploadsPerProject] = useState(4);
  const [capabilities, setCapabilities] = useState<ArtworkProviderCapabilities | null>(null);
  const [directions, setDirections] = useState<IllustratedVisualDirection[]>([]);
  const [quota, setQuota] = useState<ArtistArtworkQuotaSummary | null>(null);
  const [projects, setProjects] = useState<ArtistArtworkProject[]>([]);
  const [releases, setReleases] = useState<
    Array<{
      id: string;
      title: string;
      type: string;
      genre: string;
      releaseDate: string;
      coverUrl?: string;
      coverStatus?: string;
      songStory?: string;
      status: string;
    }>
  >([]);
  const [artistDefaults, setArtistDefaults] = useState<{
    artistName: string;
    genre?: string;
    visualMood?: string;
    thingsToAvoid: string[];
  }>({ artistName: "Independent Artist", thingsToAvoid: [] });

  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [step, setStep] = useState<StudioStepKey>("purpose");
  const [savingBrief, setSavingBrief] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);

  // Brief state
  const [title, setTitle] = useState("");
  const [releaseId, setReleaseId] = useState("");
  const [visualDirectionId, setVisualDirectionId] = useState("");
  const [aspectRatio, setAspectRatio] = useState<ArtworkAspectRatio>("1:1");
  const [artworkPurpose, setArtworkPurpose] = useState<ArtworkPurpose>("cover_artwork");
  const [selectedMoodPreset, setSelectedMoodPreset] = useState<string>("");
  const [selectedColorAtmosphereId, setSelectedColorAtmosphereId] = useState<string>("");

  const [brief, setBrief] = useState<ArtistArtworkBrief>({
    artworkPurpose: "cover_artwork",
    projectTitle: "",
    artistName: "",
    genre: "",
    mood: "",
    concept: "",
    characterSubject: "",
    environmentMood: "",
    colorFocus: "",
    colorPaletteId: "",
    symbolism: "",
    customStyleNotes: "",
    avoidList: [],
    allowLikenessReference: false,
  });
  const [avoidText, setAvoidText] = useState("");

  // Reference upload
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const [refPurpose, setRefPurpose] = useState<"style" | "likeness" | "composition" | "palette">("style");
  const [refLikenessConsent, setRefLikenessConsent] = useState(false);
  const [uploadingRef, setUploadingRef] = useState(false);

  // Developing / Refinement state
  const [isDeveloping, setIsDeveloping] = useState(false);
  const [devStageIndex, setDevStageIndex] = useState(0);
  const [providerOfflineNotice, setProviderOfflineNotice] = useState<string | null>(null);
  const [refineAdjustments, setRefineAdjustments] = useState({
    paletteShift: "",
    sceneChange: "",
    characterChange: "",
    compositionChange: "",
    lightingChange: "",
    addRemoveElements: "",
  });
  const [revisionNotes, setRevisionNotes] = useState("");
  const [commissioningStudio, setCommissioningStudio] = useState(false);

  // Typography state
  const [typography, setTypography] = useState<ArtistArtworkTypographyConfig>({
    enabled: true,
    cleanTextFree: false,
    artistName: "",
    releaseTitle: "",
    subtitle: "",
    explicitAdvisory: false,
    position: "bottom",
    alignment: "center",
    fontStyle: "editorial_bold",
    titleSizeScale: 1,
    artistSizeScale: 1,
    textColor: "#FFFFFF",
    accentColor: "#FF1E1E",
    contrastMode: "scrim_dark",
    uppercase: true,
  });
  const [savingTypography, setSavingTypography] = useState(false);

  // Delivery state
  const [exportFormat, setExportFormat] = useState<"png" | "jpeg">("png");
  const [exportResolution, setExportResolution] = useState<"3000x3000" | "native">("3000x3000");
  const [exportCleanTextFree, setExportCleanTextFree] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingLibrary, setSavingLibrary] = useState(false);
  const [applyReleaseTargetId, setApplyReleaseTargetId] = useState("");

  const devStages = [
    "Understanding your creative direction",
    "Developing your artwork",
    "Preparing your preview",
    "Artwork ready for review",
  ];

  // Advance progressive stages during async artwork development
  useEffect(() => {
    if (!isDeveloping) {
      setDevStageIndex(0);
      return;
    }
    const interval = setInterval(() => {
      setDevStageIndex((prev) => (prev < 2 ? prev + 1 : prev));
    }, 2400);
    return () => clearInterval(interval);
  }, [isDeveloping]);

  const hydrateFormFromProject = useCallback((proj?: ArtistArtworkProject | null) => {
    if (!proj?.id) return;
    setTitle(proj.title || "");
    setReleaseId(proj.releaseId || "");
    setApplyReleaseTargetId(proj.releaseId || "");
    setVisualDirectionId(proj.visualDirectionId || "");
    setAspectRatio(proj.aspectRatio || "1:1");
    if (proj.brief) {
      setBrief(proj.brief);
      if (proj.brief.artworkPurpose) {
        setArtworkPurpose(proj.brief.artworkPurpose);
      }
      if (proj.brief.colorPaletteId) {
        setSelectedColorAtmosphereId(proj.brief.colorPaletteId);
      }
      if (proj.brief.mood) {
        const matchingMood = CURATED_MOOD_PRESETS.find((m) => m.value === proj.brief.mood);
        if (matchingMood) setSelectedMoodPreset(matchingMood.id);
      }
    }
    setAvoidText((proj.brief?.avoidList || []).join(", "));
    if (proj.typography) {
      setTypography(proj.typography);
      setExportCleanTextFree(Boolean(proj.typography.cleanTextFree));
    }
  }, []);

  const loadOverview = useCallback(
    async (preferredProjectId?: string) => {
      if (!workspaceId) return;
      setLoading(true);
      try {
        const res = await api.artistArtwork.getOverview(workspaceId);
        const safeDirections = Array.isArray(res?.directions)
          ? res.directions.filter((d): d is IllustratedVisualDirection => Boolean(d?.id))
          : [];
        const safeProjects = Array.isArray(res?.projects)
          ? res.projects.filter((p): p is ArtistArtworkProject => Boolean(p?.id))
          : [];
        const safeReleases = Array.isArray(res?.releases)
          ? res.releases.filter((r) => Boolean(r?.id))
          : [];
        const defaults = res?.artistContextDefaults || {
          artistName: "Independent Artist",
          thingsToAvoid: [],
        };

        setStudioEnabled(res?.enabled !== false);
        setAllowReferenceUpload(res?.allowReferenceUpload !== false);
        setAllowFreeTierGeneration(res?.allowFreeTierGeneration !== false);
        setMaxRefUploadsPerProject(res?.maxRefUploadsPerProject ?? 4);
        setCapabilities(res?.capabilities || null);
        setDirections(safeDirections);
        setQuota(res?.quota || null);
        setProjects(safeProjects);
        setReleases(safeReleases);
        setArtistDefaults(defaults);
        if (res?.capabilities && !res.capabilities.configured) {
          setProviderOfflineNotice(res.capabilities.honestNotice);
        } else {
          setProviderOfflineNotice(null);
        }

        const targetId =
          preferredProjectId ||
          activeProjectId ||
          (initialReleaseId
            ? safeProjects.find((p) => p.releaseId === initialReleaseId)?.id
            : undefined) ||
          safeProjects[0]?.id ||
          "";

        const matched = safeProjects.find((p) => p.id === targetId);
        if (matched) {
          setActiveProjectId(matched.id);
          hydrateFormFromProject(matched);
        } else if (safeProjects.length === 0) {
          const rel =
            (initialReleaseId ? safeReleases.find((r) => r.id === initialReleaseId) : undefined) ||
            (activeRelease ? safeReleases.find((r) => r.id === activeRelease.id) : undefined) ||
            safeReleases[0];
          setActiveProjectId("");
          setReleaseId(rel?.id || "");
          setApplyReleaseTargetId(rel?.id || "");
          setTitle(rel?.title ? `${rel.title} Cover` : "New Cover Artwork");
          setVisualDirectionId(safeDirections[0]?.id || "");
          setBrief({
            artworkPurpose: "cover_artwork",
            projectTitle: rel?.title || "New Release Cover",
            artistName: defaults.artistName || "",
            genre: rel?.genre || defaults.genre || "",
            mood: defaults.visualMood || "",
            concept: rel?.songStory || "",
            characterSubject: "",
            environmentMood: "",
            colorFocus: "",
            colorPaletteId: "",
            symbolism: "",
            customStyleNotes: "",
            avoidList: defaults.thingsToAvoid || [],
            allowLikenessReference: false,
          });
          setAvoidText((defaults.thingsToAvoid || []).join(", "));
          setTypography((prev) => ({
            ...prev,
            artistName: defaults.artistName || "",
            releaseTitle: rel?.title || "",
          }));
        }
      } catch (err: any) {
        onNotify(err?.message || "Failed to load Artwork Studio.", "error");
      } finally {
        setLoading(false);
      }
    },
    [workspaceId, activeProjectId, initialReleaseId, activeRelease, hydrateFormFromProject, onNotify]
  );

  useEffect(() => {
    void loadOverview();
  }, [workspaceId]);

  // Handle cross-workspace launch intents (e.g. from ReleasesView or ArtistHome)
  useEffect(() => {
    if (!artworkLaunchIntent) return;
    const { releaseId: intentRelId, purpose } = artworkLaunchIntent;
    if (intentRelId) {
      setReleaseId(intentRelId);
      setApplyReleaseTargetId(intentRelId);
      const rel = releases.find((r) => r.id === intentRelId);
      if (rel) {
        setTitle(`${rel.title} Cover`);
        setBrief((prev) => ({
          ...prev,
          projectTitle: rel.title,
          artworkPurpose: purpose || "cover_artwork",
          genre: prev.genre || rel.genre || "",
          concept: prev.concept || rel.songStory || "",
        }));
        setTypography((prev) => ({
          ...prev,
          releaseTitle: rel.title,
        }));
      }
    }
    if (purpose) {
      setArtworkPurpose(purpose);
      setBrief((prev) => ({ ...prev, artworkPurpose: purpose }));
      const matchingPurpose = ARTWORK_PURPOSES.find((p) => p.id === purpose);
      if (matchingPurpose) {
        setAspectRatio(matchingPurpose.recommendedRatio);
      }
    }
    setArtworkLaunchIntent(null);
  }, [artworkLaunchIntent, releases, setArtworkLaunchIntent]);

  const activeProject = useMemo(
    () => projects.find((p) => p?.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const activeRevision: ArtistArtworkRevision | null = useMemo(() => {
    if (!activeProject || !activeProject.revisions?.length) return null;
    return (
      activeProject.revisions.find((r) => r?.id === activeProject.activeRevisionId) ||
      activeProject.revisions[activeProject.revisions.length - 1]
    );
  }, [activeProject]);

  const selectedDirection = useMemo(
    () => directions.find((d) => d?.id === visualDirectionId) || directions[0] || null,
    [directions, visualDirectionId]
  );

  const upsertProjectInState = useCallback(
    (proj?: ArtistArtworkProject | null, nextQuota?: ArtistArtworkQuotaSummary) => {
      if (nextQuota) setQuota(nextQuota);
      if (!proj?.id) return;
      setProjects((prev) => {
        const safePrev = Array.isArray(prev)
          ? prev.filter((p): p is ArtistArtworkProject => Boolean(p?.id))
          : [];
        const exists = safePrev.some((p) => p.id === proj.id);
        return exists
          ? safePrev.map((p) => (p.id === proj.id ? proj : p))
          : [proj, ...safePrev];
      });
      setActiveProjectId(proj.id);
      hydrateFormFromProject(proj);
    },
    [hydrateFormFromProject]
  );

  const parsedAvoidList = () =>
    avoidText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleCreateOrSaveBrief = async (goToNextStep?: StudioStepKey): Promise<ArtistArtworkProject | null> => {
    if (!workspaceId) return null;
    setSavingBrief(true);
    try {
      const payloadBrief: Partial<ArtistArtworkBrief> = {
        ...brief,
        artworkPurpose,
        colorPaletteId: selectedColorAtmosphereId || undefined,
        projectTitle: title || brief.projectTitle || "Untitled Artwork",
        avoidList: parsedAvoidList(),
      };
      let savedProj: ArtistArtworkProject | undefined;
      if (!activeProject) {
        const res = await api.artistArtwork.createProject(workspaceId, {
          title: title || brief.projectTitle || "Untitled Artwork",
          releaseId: releaseId || undefined,
          visualDirectionId: visualDirectionId || directions[0]?.id,
          aspectRatio,
          brief: payloadBrief,
          typography,
        });
        savedProj = res?.project;
        if (savedProj?.id) {
          upsertProjectInState(savedProj, res?.quota);
          onNotify("Artwork project initialized.", "success");
        }
      } else {
        const res = await api.artistArtwork.updateProject(workspaceId, activeProject.id, {
          title: title || activeProject.title,
          releaseId: releaseId || null,
          visualDirectionId: visualDirectionId || activeProject.visualDirectionId,
          aspectRatio,
          brief: payloadBrief,
          typography,
        });
        savedProj = res?.project;
        if (savedProj?.id) {
          upsertProjectInState(savedProj, res?.quota);
          onNotify("Creative brief updated.", "success");
        }
      }
      if (!savedProj?.id) {
        onNotify("Unable to sync artwork project.", "error");
        return null;
      }
      if (goToNextStep) setStep(goToNextStep);
      return savedProj;
    } catch (err: any) {
      onNotify(err?.message || "Failed to save creative brief.", "error");
      return null;
    } finally {
      setSavingBrief(false);
    }
  };

  const handleStartNewProject = async () => {
    if (!workspaceId) return;
    setCreatingProject(true);
    try {
      const rel = releases.find((r) => r.id === (releaseId || releases[0]?.id));
      const res = await api.artistArtwork.createProject(workspaceId, {
        title: rel ? `${rel.title} Artwork` : `Artwork Project ${projects.length + 1}`,
        releaseId: rel?.id,
        visualDirectionId: directions[0]?.id,
        aspectRatio: "1:1",
        brief: {
          artworkPurpose: "cover_artwork",
          projectTitle: rel?.title || `Artwork Project ${projects.length + 1}`,
          artistName: artistDefaults.artistName,
          genre: rel?.genre || artistDefaults.genre || "",
          mood: artistDefaults.visualMood || "",
          concept: rel?.songStory || "",
          avoidList: artistDefaults.thingsToAvoid || [],
        },
      });
      upsertProjectInState(res.project, res.quota);
      setStep("purpose");
      onNotify("New artwork project started.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to start artwork project.", "error");
    } finally {
      setCreatingProject(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!workspaceId || !activeProject) return;
    setDeletingProject(true);
    try {
      const res = await api.artistArtwork.deleteProject(workspaceId, activeProject.id);
      setConfirmDeleteOpen(false);
      onNotify(
        res.archived ? "Approved artwork archived cleanly." : "Artwork draft removed.",
        "info"
      );
      setActiveProjectId("");
      await loadOverview();
      setStep("purpose");
    } catch (err: any) {
      onNotify(err?.message || "Could not remove project.", "error");
    } finally {
      setDeletingProject(false);
    }
  };

  const handleSelectPurpose = (chosenPurpose: ArtworkPurpose) => {
    setArtworkPurpose(chosenPurpose);
    const purposeMeta = ARTWORK_PURPOSES.find((p) => p.id === chosenPurpose);
    if (purposeMeta) {
      setAspectRatio(purposeMeta.recommendedRatio);
    }
    setBrief((prev) => ({ ...prev, artworkPurpose: chosenPurpose }));
  };

  const handleSelectRelease = (nextRelId: string) => {
    setReleaseId(nextRelId);
    setApplyReleaseTargetId(nextRelId);
    const rel = releases.find((r) => r.id === nextRelId);
    if (rel) {
      setTitle((cur) => (!cur || cur === "New Cover Artwork" ? `${rel.title} Cover` : cur));
      setBrief((prev) => ({
        ...prev,
        projectTitle: rel.title,
        genre: prev.genre || rel.genre || "",
        concept: prev.concept || rel.songStory || "",
      }));
      setTypography((prev) => ({
        ...prev,
        releaseTitle: rel.title,
      }));
    }
  };

  const handleSelectMoodPreset = (presetId: string) => {
    const preset = CURATED_MOOD_PRESETS.find((m) => m.id === presetId);
    if (!preset) return;
    setSelectedMoodPreset(presetId);
    setBrief((prev) => ({ ...prev, mood: preset.value }));
  };

  const handleSelectColorAtmosphere = (paletteId: string) => {
    const pal = CURATED_COLOR_ATMOSPHERES.find((c) => c.id === paletteId);
    if (!pal) {
      setSelectedColorAtmosphereId("");
      setBrief((prev) => ({ ...prev, colorPaletteId: "", colorFocus: "" }));
      return;
    }
    setSelectedColorAtmosphereId(paletteId);
    setBrief((prev) => ({
      ...prev,
      colorPaletteId: paletteId,
      colorFocus: pal.colorFocus,
    }));
  };

  // Direct Commission through KeedoHub Studio (One Brief, Zero Duplicate Modals)
  const handleCommissionKeedoHubStudio = async () => {
    if (!workspaceId) return;
    setCommissioningStudio(true);
    try {
      const proj = await handleCreateOrSaveBrief();
      const rel = releases.find((r) => r.id === (releaseId || proj?.releaseId));
      const dirName = selectedDirection?.name || "Selected Art Direction";
      const purposeMeta = ARTWORK_PURPOSES.find((p) => p.id === artworkPurpose);
      const purposeLabel = purposeMeta?.label || "Cover Artwork";

      await submitStudioRequest({
        title: `${purposeLabel}: ${title || proj?.title || "New Artwork"}`,
        serviceName: "Custom Artwork & Illustration",
        requestType: "artwork",
        releaseId: rel?.id,
        priority: "high",
        briefDetails: [
          `Purpose: ${purposeLabel}`,
          `Art Direction: ${dirName} (${selectedDirection?.familyLabel || ""})`,
          brief.mood ? `Mood & Atmosphere: ${brief.mood}` : "",
          brief.colorFocus ? `Color Atmosphere: ${brief.colorFocus}` : "",
          brief.concept ? `Creative Notes / Story: ${brief.concept}` : "",
          `Artist Identity: ${brief.artistName || artistDefaults.artistName}`,
          rel ? `Linked Release: "${rel.title}" (${rel.type} · ${rel.genre})` : "",
          `Aspect Ratio: ${aspectRatio}`,
          avoidText ? `Avoid: ${avoidText}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        metadata: {
          artworkProjectId: proj?.id,
          artworkPurpose,
          visualDirectionId,
          aspectRatio,
          releaseId: rel?.id,
        },
      } as any);

      await refreshWorkspace();
      onNotify("Creative brief submitted directly to KeedoHub Studio.", "success");
      onNavigateSection("requests");
    } catch (err: any) {
      onNotify(err?.message || "Failed to commission KeedoHub Studio.", "error");
    } finally {
      setCommissioningStudio(false);
    }
  };

  const handleDevelopArtwork = async (isRefinement: boolean) => {
    if (!workspaceId) return;
    if (!studioEnabled || (capabilities && !capabilities.configured)) {
      const msg =
        capabilities?.honestNotice ||
        "Instant artwork development is currently paused on this server. You can commission bespoke artwork directly through KeedoHub Studio.";
      setProviderOfflineNotice(msg);
      onNotify(msg, "info");
      return;
    }

    const proj = await handleCreateOrSaveBrief();
    if (!proj) return;

    setIsDeveloping(true);
    setProviderOfflineNotice(null);
    try {
      const res = await api.artistArtwork.generateConcept(workspaceId, proj.id, {
        visualDirectionId: visualDirectionId || proj.visualDirectionId,
        aspectRatio,
        artworkPurpose,
        mood: brief.mood,
        colorFocus: brief.colorFocus,
        colorPaletteId: selectedColorAtmosphereId || undefined,
        concept: brief.concept || undefined,
        ...(isRefinement && activeRevision
          ? {
              parentRevisionId: activeRevision.id,
              revisionNotes: revisionNotes.trim() || undefined,
              adjustments: refineAdjustments,
            }
          : {}),
      });
      upsertProjectInState(res.project, res.quota);
      if (isRefinement) {
        setRefineAdjustments({
          paletteShift: "",
          sceneChange: "",
          characterChange: "",
          compositionChange: "",
          lightingChange: "",
          addRemoveElements: "",
        });
        setRevisionNotes("");
      }
      setStep("refine");
      onNotify(
        isRefinement
          ? `Refined variation v${res.revision?.versionNumber || ""} ready for review.`
          : "Artwork developed successfully.",
        "success"
      );
    } catch (err: any) {
      if (err?.project) upsertProjectInState(err.project, err.quota);
      if (err?.code === "PROVIDER_UNCONFIGURED" || err?.code === "STUDIO_DISABLED") {
        setProviderOfflineNotice(err.message);
      }
      onNotify(err?.message || "Artwork development could not be completed.", "error");
    } finally {
      setIsDeveloping(false);
    }
  };

  const handleCancelDevelopment = async () => {
    if (!workspaceId || !activeProject) return;
    try {
      const res = await api.artistArtwork.cancelGeneration(workspaceId, activeProject.id);
      upsertProjectInState(res.project);
      setIsDeveloping(false);
      onNotify("Artwork development cancelled.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Unable to cancel request.", "error");
    }
  };

  const handleReferenceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !workspaceId) return;

    if (refPurpose === "likeness" && !refLikenessConsent) {
      onNotify("Confirm likeness permission before attaching a likeness reference.", "error");
      return;
    }

    let proj = activeProject;
    if (!proj) {
      proj = await handleCreateOrSaveBrief();
      if (!proj) return;
    }

    setUploadingRef(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Failed to read file."));
        reader.readAsDataURL(file);
      });
      const res = await api.artistArtwork.uploadReference(workspaceId, proj.id, {
        dataUrl,
        fileName: file.name,
        purpose: refPurpose,
        likenessConsentGranted: refPurpose === "likeness" ? refLikenessConsent : false,
      });
      upsertProjectInState(res.project);
      onNotify(`Reference "${file.name}" attached privately.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Reference upload failed.", "error");
    } finally {
      setUploadingRef(false);
    }
  };

  const handleRemoveReference = async (refId: string) => {
    if (!workspaceId || !activeProject) return;
    try {
      const res = await api.artistArtwork.deleteReference(workspaceId, activeProject.id, refId);
      upsertProjectInState(res.project);
      onNotify("Reference removed.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Failed to remove reference.", "error");
    }
  };

  const handleApplyRefinementQuickAction = (action: (typeof REFINEMENT_QUICK_ACTIONS)[number]) => {
    setRefineAdjustments((prev) => ({
      ...prev,
      [action.field]: action.value,
    }));
    onNotify(`Applied adjustment: ${action.label}`, "info");
  };

  const handleApproveConcept = async () => {
    if (!workspaceId || !activeProject || !activeRevision) return;
    try {
      const res = await api.artistArtwork.approveRevision(
        workspaceId,
        activeProject.id,
        activeRevision.id
      );
      upsertProjectInState(res.project, res.quota);
      setStep("deliver");
      onNotify(`Artwork v${activeRevision.versionNumber} approved. Proceed to export or release delivery.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to approve artwork.", "error");
    }
  };

  const handleSaveTypography = async () => {
    if (!workspaceId || !activeProject) return;
    setSavingTypography(true);
    try {
      const res = await api.artistArtwork.updateProject(workspaceId, activeProject.id, {
        typography,
      });
      upsertProjectInState(res.project, res.quota);
      setExportCleanTextFree(Boolean(typography.cleanTextFree));
      onNotify("Typography settings saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save typography.", "error");
    } finally {
      setSavingTypography(false);
    }
  };

  const handleExportMaster = async () => {
    if (!workspaceId || !activeProject || !activeRevision) return;
    setExporting(true);
    try {
      const res = await api.artistArtwork.exportMaster(workspaceId, activeProject.id, {
        revisionId: activeRevision.id,
        format: exportFormat,
        targetResolution: exportResolution,
        cleanTextFree: exportCleanTextFree,
        typography,
      });
      upsertProjectInState(res.project, res.quota);

      const link = document.createElement("a");
      link.href = res.imageDataUrl;
      link.download = res.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      onNotify(
        `Verified ${res.exportRecord.width}×${res.exportRecord.height}px ${res.exportRecord.format.toUpperCase()} downloaded.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Export failed.", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleSaveToLibraryOrRelease = async (applyToRelease: boolean) => {
    if (!workspaceId || !activeProject || !activeRevision) return;
    if (applyToRelease && !applyReleaseTargetId) {
      onNotify("Select an active release first before applying cover artwork.", "error");
      return;
    }
    setSavingLibrary(true);
    try {
      const res = await api.artistArtwork.saveToLibrary(workspaceId, activeProject.id, {
        revisionId: activeRevision.id,
        format: exportFormat,
        targetResolution: exportResolution,
        cleanTextFree: exportCleanTextFree,
        typography,
        applyToRelease,
        releaseId: applyToRelease ? applyReleaseTargetId : undefined,
      });
      upsertProjectInState(res.project, res.quota);
      await refreshWorkspace();
      onNotify(
        applyToRelease
          ? `Artwork applied as Cover Art for release.`
          : `Artwork saved to My Work Library.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Failed to save artwork asset.", "error");
    } finally {
      setSavingLibrary(false);
    }
  };

  const previewFontClass =
    typography.fontStyle === "classic_serif"
      ? "font-serif"
      : typography.fontStyle === "mono_street"
      ? "font-mono"
      : "font-['Space_Grotesk']";

  const previewFontTracking =
    typography.fontStyle === "mono_street"
      ? "tracking-[0.14em]"
      : typography.fontStyle === "comic_display"
      ? "tracking-[0.02em]"
      : "tracking-tight";

  if (loading) {
    return (
      <div className="workspace-os-glass rounded-3xl p-8 text-center text-xs text-[var(--bento-muted)]">
        Opening Artwork Studio...
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Studio Header Bar & Project Selector */}
      <div className="workspace-os-stage rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-bold">
              KeedoHub Artwork Studio
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
              Art-Directed Illustrated Worldbuilding
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
              Turn your music identity, release concept, and visual references into professional illustrated cover art and campaign visuals.
            </p>
          </div>

          {quota && (
            <div className="grid grid-cols-3 divide-x divide-[var(--bento-border)] rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/50 px-2 py-2.5 text-center tabular-nums shrink-0">
              <div className="px-3">
                <span className="block text-sm font-bold text-[var(--bento-text)]">
                  {quota.generationsUsed} / {quota.generationsLimit}
                </span>
                <span className="text-[10px] text-[var(--bento-subtle)]">Concepts</span>
              </div>
              <div className="px-3">
                <span className="block text-sm font-bold text-[var(--bento-text)]">
                  {quota.exportsUsed} / {quota.exportsLimit}
                </span>
                <span className="text-[10px] text-[var(--bento-subtle)]">Exports</span>
              </div>
              <div className="px-3">
                <span className="block text-sm font-bold text-[var(--bento-text)] capitalize">
                  {quota.tier}
                </span>
                <span className="text-[10px] text-[var(--bento-subtle)]">Plan Tier</span>
              </div>
            </div>
          )}
        </div>

        {/* Project Selector & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <select
              aria-label="Select artwork project"
              value={activeProjectId}
              onChange={(e) => {
                const chosen = projects.find((p) => p.id === e.target.value);
                if (chosen) {
                  setActiveProjectId(chosen.id);
                  hydrateFormFromProject(chosen);
                }
              }}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] min-w-[220px] max-w-full"
            >
              {projects.length === 0 ? (
                <option value="">Draft — {title || "New Artwork"}</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} · {p.revisions?.length || 0} variations · {p.status.replace(/_/g, " ")}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={handleStartNewProject}
              disabled={creatingProject}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{creatingProject ? "Starting..." : "New Artwork Project"}</span>
            </button>

            {activeProject && (
              <>
                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-rose-400 hover:border-rose-500/40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{activeProject.status === "approved" || activeProject.status === "exported" ? "Archive" : "Delete"}</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
                    <span className="text-rose-200">
                      {activeProject.status === "approved" || activeProject.status === "exported"
                        ? "Archive project?"
                        : "Delete draft?"}
                    </span>
                    <button
                      type="button"
                      disabled={deletingProject}
                      onClick={handleDeleteProject}
                      className="font-bold text-rose-300 hover:text-white cursor-pointer"
                    >
                      {deletingProject ? "Working..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="text-[var(--bento-muted)] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            disabled={commissioningStudio}
            onClick={handleCommissionKeedoHubStudio}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/40 px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>{commissioningStudio ? "Submitting..." : "Commission KeedoHub Studio"}</span>
          </button>
        </div>

        {/* Honest Provider Status Notice */}
        {(!studioEnabled || (capabilities && !capabilities.configured) || providerOfflineNotice) && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 text-xs text-amber-200">
              <p className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Instant automated development is currently unavailable on this server.</span>
              </p>
              <p className="text-amber-100/80 leading-relaxed">
                {providerOfflineNotice ||
                  capabilities?.honestNotice ||
                  "You can configure your brief, select visual directions and color atmospheres, and commission bespoke artwork directly through KeedoHub Studio."}
              </p>
            </div>
            <button
              type="button"
              disabled={commissioningStudio}
              onClick={handleCommissionKeedoHubStudio}
              className="rounded-xl bg-amber-500 text-black px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Commission KeedoHub Studio
            </button>
          </div>
        )}

        {/* 5-Step Unified Flow Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1">
          {STEPS.map((s) => {
            const isSelected = step === s.key;
            const disabled = (s.key === "refine" || s.key === "deliver") && !activeRevision;
            return (
              <button
                key={s.key}
                type="button"
                disabled={disabled}
                onClick={() => setStep(s.key)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isSelected
                    ? "bg-theme-accent shadow-xs"
                    : "border border-[var(--bento-border)] bg-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40"
                }`}
              >
                <span className="font-mono text-[10px] opacity-75">{s.num}</span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1 — ARTWORK PURPOSE & RELEASE LINK */}
      {step === "purpose" && (
        <div className="workspace-os-glass rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[var(--bento-text)]">
                01. Artwork Purpose
              </h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Select the creative format for this artwork. Format ratios and master outputs are calibrated automatically.
              </p>
            </div>
            <button
              type="button"
              disabled={savingBrief}
              onClick={() => void handleCreateOrSaveBrief("direction")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <span>Continue to Direction</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ARTWORK_PURPOSES.map((opt) => {
              const isSelected = artworkPurpose === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectPurpose(opt.id)}
                  className={`text-left rounded-2xl border p-4 sm:p-5 space-y-2.5 transition-all cursor-pointer ${
                    isSelected
                      ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 ring-1 ring-[var(--accent-color)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)]/40 hover:border-[var(--bento-muted)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--accent-pill-text)]">
                      {opt.formatTag}
                    </span>
                    {isSelected && <Check className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />}
                  </div>
                  <h4 className="text-base font-bold text-[var(--bento-text)]">{opt.label}</h4>
                  <p className="text-xs font-semibold text-[var(--bento-subtle)]">{opt.subtitle}</p>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{opt.description}</p>
                </button>
              );
            })}
          </div>

          {/* Release Link Card */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/30 p-4 space-y-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Attach to a Release (Optional)
            </label>
            <p className="text-xs text-[var(--bento-muted)]">
              Linking a release prefills track story and genre, and allows 1-click application as official streaming cover art.
            </p>
            <div className="pt-1">
              <select
                aria-label="Linked release"
                value={releaseId}
                onChange={(e) => handleSelectRelease(e.target.value)}
                className="w-full sm:max-w-md rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] font-medium"
              >
                <option value="">Standalone artwork (no release attached)</option>
                {releases.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.type} · {r.genre})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2 — CREATIVE DIRECTION */}
      {step === "direction" && (
        <div className="workspace-os-glass rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[var(--bento-text)]">
                02. Creative Direction
              </h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Curated visual systems designed for expressive music illustration. Preview visual language and color harmony.
              </p>
            </div>
            <button
              type="button"
              disabled={savingBrief}
              onClick={() => void handleCreateOrSaveBrief("brief")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <span>Continue to Creative Brief</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {directions.map((dir) => {
              const isSelected = dir.id === (visualDirectionId || directions[0]?.id);
              const lockedByTier = dir.tierAccess === "pro" && !quota?.canUseProDirections;
              return (
                <button
                  key={dir.id}
                  type="button"
                  disabled={lockedByTier}
                  onClick={() => {
                    setVisualDirectionId(dir.id);
                    setTypography((prev) => ({
                      ...prev,
                      fontStyle: (dir.typographyPairing as any) || prev.fontStyle,
                    }));
                  }}
                  className={`text-left rounded-2xl border p-4 space-y-3 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    isSelected
                      ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 ring-1 ring-[var(--accent-color)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)]/40 hover:border-[var(--bento-muted)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--accent-pill-text)]">
                        {dir.familyLabel}
                      </span>
                      <h4 className="text-sm font-bold text-[var(--bento-text)]">{dir.name}</h4>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-bold">
                      {lockedByTier ? (
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <Lock className="w-3 h-3" />
                          Artist Pro
                        </span>
                      ) : isSelected ? (
                        <span className="inline-flex items-center gap-1 text-[var(--accent-pill-text)]">
                          <Check className="w-3.5 h-3.5" />
                          Selected
                        </span>
                      ) : dir.tierAccess === "pro" ? (
                        <span className="text-[var(--bento-muted)]">Pro Direction</span>
                      ) : null}
                    </div>
                  </div>

                  {/* Visual Style Preview Card */}
                  <DirectionArtworkPreview
                    directionId={dir.id}
                    swatches={dir.swatchHexes}
                    title={dir.name}
                  />

                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{dir.tagline}</p>

                  <div className="text-[11px] text-[var(--bento-subtle)] space-y-0.5 pt-1 border-t border-[var(--bento-border)]/70">
                    <p className="truncate">Linework: {dir.lineworkAndShading}</p>
                    <p className="truncate">Surface: {dir.textureNotes}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 3 — GUIDED CREATIVE BRIEF */}
      {step === "brief" && (
        <div className="workspace-os-glass rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[var(--bento-text)]">
                03. Guided Creative Brief
              </h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Prefilled from Artist DNA and your release. Select atmosphere and mood with one click.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={commissioningStudio}
                onClick={handleCommissionKeedoHubStudio}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <span>{commissioningStudio ? "Submitting..." : "Commission Studio"}</span>
              </button>
              <button
                type="button"
                disabled={
                  isDeveloping ||
                  !studioEnabled ||
                  Boolean(capabilities && !capabilities.configured) ||
                  (quota ? quota.generationsUsed >= quota.generationsLimit : false)
                }
                onClick={() => void handleDevelopArtwork(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <span>{isDeveloping ? "Developing Artwork..." : "Develop Artwork"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Developing Stage Indicator */}
          {isDeveloping && (
            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[var(--accent-pill-text)]">
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{devStages[devStageIndex]}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCancelDevelopment}
                  className="text-xs underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bento-border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-color)] transition-all duration-700"
                  style={{ width: `${Math.min(95, (devStageIndex + 1) * 30)}%` }}
                />
              </div>
            </div>
          )}

          {/* Core Info */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--bento-muted)] mb-1">
                Artwork Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setBrief((b) => ({ ...b, projectTitle: e.target.value }));
                }}
                placeholder="e.g. Midnight Over Lagos"
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--bento-muted)] mb-1">
                Artist Name
              </label>
              <input
                type="text"
                value={brief.artistName}
                onChange={(e) => setBrief((b) => ({ ...b, artistName: e.target.value }))}
                placeholder="Stage name or collective"
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] font-medium"
              />
            </div>
          </div>

          {/* Curated Mood Selectors */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Atmospheric Mood
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {CURATED_MOOD_PRESETS.map((m) => {
                const isSelected = selectedMoodPreset === m.id || brief.mood === m.value;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMoodPreset(m.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 text-[var(--accent-pill-text)] font-bold"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)]/40 text-[var(--bento-muted)] hover:border-[var(--bento-muted)]"
                    }`}
                  >
                    <p className="text-xs truncate">{m.label}</p>
                    <p className="text-[10px] text-[var(--bento-subtle)] truncate mt-0.5">{m.cue}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Curated Color Atmospheres */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-[var(--bento-text)]">
                Color Atmosphere (Optional)
              </label>
              {selectedColorAtmosphereId && (
                <button
                  type="button"
                  onClick={() => handleSelectColorAtmosphere("")}
                  className="text-[11px] text-[var(--bento-subtle)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  Reset to Direction Default
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {CURATED_COLOR_ATMOSPHERES.map((pal) => {
                const isSelected = selectedColorAtmosphereId === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => handleSelectColorAtmosphere(pal.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 ring-1 ring-[var(--accent-color)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)]/40 hover:border-[var(--bento-muted)]"
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      {pal.hexes.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <p className="text-xs font-bold text-[var(--bento-text)] truncate">{pal.label}</p>
                    <p className="text-[10px] text-[var(--bento-subtle)] truncate">{pal.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Optional Creative Details */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/30 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowOptionalDetails((prev) => !prev)}
              className="w-full p-4 flex items-center justify-between text-left text-xs font-semibold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)]/20"
            >
              <span>Additional Creative Details &amp; References (Optional)</span>
              {showOptionalDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showOptionalDetails && (
              <div className="p-4 pt-0 space-y-4 border-t border-[var(--bento-border)]">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-muted)] mb-1">
                    Additional Creative Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={brief.concept || ""}
                    onChange={(e) => setBrief((b) => ({ ...b, concept: e.target.value }))}
                    placeholder="Specific narrative details, props, character attitudes, or surreal twists..."
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] leading-relaxed"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-muted)] mb-1">
                      Things to Avoid (Optional)
                    </label>
                    <input
                      type="text"
                      value={avoidText}
                      onChange={(e) => setAvoidText(e.target.value)}
                      placeholder="e.g. stock skulls, clocks, neon borders"
                      className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-muted)] mb-1">
                      Format Ratio Override
                    </label>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as ArtworkAspectRatio)}
                      className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    >
                      <option value="1:1">1:1 Square (Streaming Cover Master)</option>
                      <option value="4:5">4:5 Portrait (Artist Visual / Feed)</option>
                      <option value="16:9">16:9 Widescreen (Promo Key Art)</option>
                      <option value="9:16">9:16 Vertical (Canvas / Story)</option>
                    </select>
                  </div>
                </div>

                {/* References Upload */}
                {allowReferenceUpload && (
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--bento-text)]">
                        Private Visual References ({activeProject?.references?.length || 0} / {maxRefUploadsPerProject})
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          value={refPurpose}
                          onChange={(e) => setRefPurpose(e.target.value as any)}
                          className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                        >
                          <option value="style">Style Reference</option>
                          <option value="palette">Color Palette</option>
                          <option value="composition">Composition</option>
                          <option value="likeness">Artist Portrait</option>
                        </select>
                        <input
                          ref={refInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handleReferenceFileSelected}
                        />
                        <button
                          type="button"
                          disabled={
                            uploadingRef ||
                            (activeProject?.references?.length || 0) >= maxRefUploadsPerProject ||
                            (refPurpose === "likeness" && !refLikenessConsent)
                          }
                          onClick={() => refInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-40"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingRef ? "Validating..." : "Attach File"}</span>
                        </button>
                      </div>
                    </div>

                    {refPurpose === "likeness" && (
                      <label className="flex items-start gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/60 p-2.5 text-xs text-[var(--bento-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={refLikenessConsent}
                          onChange={(e) => setRefLikenessConsent(e.target.checked)}
                          className="mt-0.5 rounded border-[var(--bento-border)]"
                        />
                        <span>
                          I confirm this portrait depicts me or an artist whose explicit likeness permission I hold for illustrated artwork use.
                        </span>
                      </label>
                    )}

                    {activeProject && activeProject.references.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {activeProject.references.map((ref) => (
                          <div
                            key={ref.id}
                            className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] overflow-hidden flex items-center justify-between p-2 text-xs"
                          >
                            <span className="truncate pr-1 font-medium text-[var(--bento-text)]">
                              {ref.fileName}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveReference(ref.id)}
                              className="text-[var(--bento-muted)] hover:text-rose-400 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 4 — DEVELOP & REFINE */}
      {step === "refine" && activeProject && activeRevision && (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          {/* Active Artwork View & Revision Strip */}
          <div className="workspace-os-glass rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[var(--bento-text)]">
                  Artwork v{activeRevision.versionNumber} · {activeRevision.directionName}
                </h3>
                <p className="text-[11px] text-[var(--bento-subtle)] tabular-nums">
                  {activeRevision.width}×{activeRevision.height}px {activeRevision.format} ·{" "}
                  {formatBytes(activeRevision.sizeBytes)}
                </p>
              </div>
              {activeProject.approvedRevisionId === activeRevision.id ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Approved
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleApproveConcept()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve Artwork</span>
                </button>
              )}
            </div>

            <div className="aspect-square rounded-2xl overflow-hidden border border-[var(--bento-border)] bg-black/50">
              <AuthenticatedArtworkImage
                fileUrl={activeRevision.fileUrl}
                alt={`${activeProject.title} variation ${activeRevision.versionNumber}`}
                className="w-full h-full object-contain"
              />
            </div>

            {/* Revision Strip */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--bento-text)]">
                  Artwork Variations ({activeProject.revisions.length})
                </span>
                <span className="text-[11px] text-[var(--bento-subtle)]">
                  Select to review or rollback
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {activeProject.revisions.map((rev) => {
                  const isCurrent = rev.id === activeRevision.id;
                  return (
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => {
                        api.artistArtwork
                          .updateProject(workspaceId, activeProject.id, {
                            activeRevisionId: rev.id,
                          })
                          .then((r) => upsertProjectInState(r.project, r.quota));
                      }}
                      className={`rounded-xl overflow-hidden border text-left cursor-pointer transition-all ${
                        isCurrent
                          ? "border-[var(--accent-color)] ring-1 ring-[var(--accent-color)]"
                          : "border-[var(--bento-border)] opacity-70 hover:opacity-100"
                      }`}
                    >
                      <div className="aspect-square bg-black/40">
                        <AuthenticatedArtworkImage
                          fileUrl={rev.fileUrl}
                          alt={`v${rev.versionNumber}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-1 text-[10px] font-mono text-[var(--bento-text)] flex items-center justify-between">
                        <span>v{rev.versionNumber}</span>
                        {activeProject.approvedRevisionId === rev.id && (
                          <Check className="w-2.5 h-2.5 text-emerald-400" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Refine Controls */}
          <div className="workspace-os-glass rounded-3xl p-5 space-y-4">
            <div className="border-b border-[var(--bento-border)] pb-3">
              <h3 className="text-sm sm:text-base font-bold text-[var(--bento-text)] flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <span>Refine My Artwork</span>
              </h3>
              <p className="text-xs text-[var(--bento-muted)] mt-1">
                Tap quick adjustments or describe specific shifts to develop a refined variation.
              </p>
            </div>

            {/* 1-Tap Refinement Chips */}
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-[var(--bento-text)]">
                Quick Adjustments
              </label>
              <div className="grid grid-cols-2 gap-2">
                {REFINEMENT_QUICK_ACTIONS.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => handleApplyRefinementQuickAction(act)}
                    className="p-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/40 hover:bg-[var(--bento-elevated)]/50 text-left text-xs font-semibold text-[var(--bento-text)] cursor-pointer truncate"
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">
                  Palette Shift
                </label>
                <input
                  type="text"
                  value={refineAdjustments.paletteShift}
                  onChange={(e) =>
                    setRefineAdjustments((a) => ({ ...a, paletteShift: e.target.value }))
                  }
                  placeholder="e.g. Warmer gold tones"
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">
                  Character &amp; Pose
                </label>
                <input
                  type="text"
                  value={refineAdjustments.characterChange}
                  onChange={(e) =>
                    setRefineAdjustments((a) => ({ ...a, characterChange: e.target.value }))
                  }
                  placeholder="e.g. Side profile angle"
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">
                Refinement Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                placeholder="Any additional direction for the next variation..."
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={
                  isDeveloping ||
                  !studioEnabled ||
                  Boolean(capabilities && !capabilities.configured) ||
                  (quota ? quota.generationsUsed >= quota.generationsLimit : false)
                }
                onClick={() => void handleDevelopArtwork(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isDeveloping ? "animate-spin" : ""}`} />
                <span>{isDeveloping ? "Developing Variation..." : "Refine My Artwork"}</span>
              </button>

              <button
                type="button"
                onClick={() => setStep("deliver")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <span>Proceed to Approve &amp; Deliver</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 5 — APPROVE, MASTER & DELIVER */}
      {step === "deliver" && activeProject && activeRevision && (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          {/* Live Cover Canvas Preview */}
          <div className="workspace-os-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[var(--bento-text)]">
                  Master Cover Canvas
                </h3>
                <p className="text-[11px] text-[var(--bento-subtle)]">
                  Deterministic post-production typesetting composited at 3000×3000px resolution.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]">
                <button
                  type="button"
                  onClick={() => {
                    setTypography((t) => ({ ...t, cleanTextFree: false, enabled: true }));
                    setExportCleanTextFree(false);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${
                    !typography.cleanTextFree
                      ? "bg-theme-accent"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  Typeset Cover
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTypography((t) => ({ ...t, cleanTextFree: true }));
                    setExportCleanTextFree(true);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${
                    typography.cleanTextFree
                      ? "bg-theme-accent"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  Text-Free Art
                </button>
              </div>
            </div>

            {/* Stage Canvas */}
            <div className="aspect-square relative rounded-2xl overflow-hidden border border-[var(--bento-border)] bg-black">
              <AuthenticatedArtworkImage
                fileUrl={activeRevision.fileUrl}
                alt="Master preview artwork"
                className="w-full h-full object-cover"
              />

              {!typography.cleanTextFree && typography.enabled && (
                <>
                  {typography.contrastMode !== "shadow_only" && (
                    <div
                      className={`absolute left-0 right-0 pointer-events-none ${
                        typography.position === "top"
                          ? "top-0 h-[28%]"
                          : typography.position === "center"
                          ? "top-[36%] h-[28%]"
                          : typography.position === "split_top_bottom"
                          ? "inset-0"
                          : "bottom-0 h-[30%]"
                      }`}
                      style={
                        typography.position === "split_top_bottom"
                          ? {
                              background:
                                typography.contrastMode === "scrim_light"
                                  ? "linear-gradient(to bottom, rgba(255,255,255,0.65) 0%, transparent 22%, transparent 74%, rgba(255,255,255,0.65) 100%)"
                                  : "linear-gradient(to bottom, rgba(8,8,10,0.58) 0%, transparent 22%, transparent 72%, rgba(8,8,10,0.62) 100%)",
                            }
                          : {
                              backgroundColor:
                                typography.contrastMode === "scrim_light"
                                  ? "rgba(255,255,255,0.65)"
                                  : "rgba(8,8,10,0.56)",
                            }
                      }
                    />
                  )}

                  <div
                    className={`absolute inset-0 p-[6.5%] flex flex-col pointer-events-none ${
                      typography.position === "top"
                        ? "justify-start"
                        : typography.position === "center"
                        ? "justify-center"
                        : typography.position === "split_top_bottom"
                        ? "justify-between"
                        : "justify-end"
                    } ${
                      typography.alignment === "left"
                        ? "items-start text-left"
                        : typography.alignment === "right"
                        ? "items-end text-right"
                        : "items-center text-center"
                    } ${previewFontClass} ${previewFontTracking} ${
                      typography.uppercase ? "uppercase" : ""
                    }`}
                  >
                    {typography.position === "split_top_bottom" ? (
                      <>
                        {typography.artistName && (
                          <p
                            className="font-bold drop-shadow"
                            style={{
                              color: typography.accentColor,
                              fontSize: `${Math.round(14 * typography.artistSizeScale)}px`,
                            }}
                          >
                            {typography.artistName}
                          </p>
                        )}
                        <div>
                          {typography.releaseTitle && (
                            <p
                              className="font-bold leading-[1.08] drop-shadow-md"
                              style={{
                                color: typography.textColor,
                                fontSize: `${Math.round(28 * typography.titleSizeScale)}px`,
                              }}
                            >
                              {typography.releaseTitle}
                            </p>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-1 max-w-full">
                        {typography.artistName && (
                          <p
                            className="font-bold drop-shadow"
                            style={{
                              color: typography.accentColor,
                              fontSize: `${Math.round(14 * typography.artistSizeScale)}px`,
                            }}
                          >
                            {typography.artistName}
                          </p>
                        )}
                        {typography.releaseTitle && (
                          <p
                            className="font-bold leading-[1.08] drop-shadow-md"
                            style={{
                              color: typography.textColor,
                              fontSize: `${Math.round(28 * typography.titleSizeScale)}px`,
                            }}
                          >
                            {typography.releaseTitle}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {typography.explicitAdvisory && (
                    <div className="absolute bottom-[4.5%] right-[4.5%] border-2 border-white bg-[#09090B] px-2 py-1 text-center text-white pointer-events-none">
                      <span className="block text-[9px] font-extrabold leading-none tracking-tight">
                        PARENTAL ADVISORY
                      </span>
                      <span className="block text-[7px] font-bold leading-tight tracking-wider">
                        EXPLICIT CONTENT
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Typography Settings & Delivery Actions */}
          <div className="workspace-os-glass rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
              <h3 className="text-sm sm:text-base font-bold text-[var(--bento-text)] flex items-center gap-1.5">
                <Type className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <span>Typography &amp; Delivery</span>
              </h3>
              <button
                type="button"
                disabled={savingTypography}
                onClick={() => void handleSaveTypography()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingTypography ? "Saving..." : "Save Typesetting"}</span>
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={typography.releaseTitle}
                  onChange={(e) => setTypography((t) => ({ ...t, releaseTitle: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--bento-muted)] mb-1">
                  Artist
                </label>
                <input
                  type="text"
                  value={typography.artistName}
                  onChange={(e) => setTypography((t) => ({ ...t, artistName: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>

            {/* Delivery Actions */}
            <div className="space-y-2.5 pt-2 border-t border-[var(--bento-border)]">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExportMaster()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-45"
              >
                <Download className="w-4 h-4" />
                <span>{exporting ? "Mastering 3000×3000..." : "Download 3000×3000 Master"}</span>
              </button>

              <button
                type="button"
                disabled={savingLibrary}
                onClick={() => void handleSaveToLibraryOrRelease(false)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-45"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingLibrary ? "Saving..." : "Save to My Work Library"}</span>
              </button>
            </div>

            {/* Attach Directly to Release */}
            <div className="pt-3 border-t border-[var(--bento-border)] space-y-2">
              <label className="block text-[11px] font-semibold text-[var(--bento-muted)]">
                Apply Directly as Release Cover Art
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={applyReleaseTargetId}
                  onChange={(e) => setApplyReleaseTargetId(e.target.value)}
                  className="flex-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)]"
                >
                  <option value="">Select target release...</option>
                  {releases.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.type})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={savingLibrary || !applyReleaseTargetId}
                  onClick={() => void handleSaveToLibraryOrRelease(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap cursor-pointer disabled:opacity-45"
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  <span>Apply Cover Art</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
