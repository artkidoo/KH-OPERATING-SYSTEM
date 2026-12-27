import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileCheck2,
  Image as ImageIcon,
  Layers,
  Lock,
  Megaphone,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api, getStoredToken } from "../../services/api";
import {
  AdminArtworkStudioConfig,
  AdminArtworkStudioOverview,
  ArtistArtworkProject,
  ArtistArtworkQuotaSummary,
  ArtworkAspectRatio,
  ArtworkProviderCapabilities,
  ContentItem,
  IllustratedVisualDirection,
  SystemAdminRole,
} from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import { AdminTableSkeleton } from "../skeletons/ModuleSkeletons";
import { DirectionSampleCover } from "../workspace/artworkCatalog";
import { ContentStudioV2AdminSection } from "./ContentStudioV2AdminSection";

function AdminRevisionThumbnail({
  fileUrl,
  alt,
  className = "w-16 h-16 rounded-lg object-cover border border-theme-main shrink-0",
}: {
  fileUrl: string;
  alt: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    const token = getStoredToken();
    fetch(fileUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : Promise.reject()))
      .then((blob) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setSrc(objUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [fileUrl]);

  if (!src) {
    return (
      <div
        className={`bg-black/40 border border-theme-main flex items-center justify-center text-[10px] text-theme-muted shrink-0 ${className}`}
      >
        Art
      </div>
    );
  }
  return <img src={src} alt={alt} className={className} />;
}

type CatalogTemplateItem = {
  id: string;
  title: string;
  category: string;
  deliverableFormat: string;
  tierAccess: string;
  estimatedTurnaround: string;
  description: string;
  published?: boolean;
};

type AdminWorkspaceSummary = {
  id: string;
  name: string;
  artistName: string;
  genre: string;
  effectiveTier?: "free" | "pro" | "premier";
  evergreenAccess?: {
    engineApproved: boolean;
    approvedProductIds: string[];
    revokedProductIds: string[];
    updatedAt?: string;
    updatedBy?: string;
  };
  releaseCount: number;
  projectCount: number;
  releases: Array<{
    id: string;
    title: string;
    releaseType: string;
    releaseDate: string;
    status: string;
    coverUrl?: string;
  }>;
};

export type ArtworkAdminSubTab =
  | "studio"
  | "catalog"
  | "content-engine"
  | "directions"
  | "config"
  | "moderation"
  | "logs";

export const ArtistArtworkAdminPanel: React.FC<{
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
  initialWorkspaceId?: string | null;
  initialSubTab?: ArtworkAdminSubTab;
  hideContentEngineTab?: boolean;
  lockedSubTab?: ArtworkAdminSubTab;
}> = ({
  currentUserRole,
  onRefreshStats,
  initialWorkspaceId,
  initialSubTab = "studio",
  hideContentEngineTab = false,
  lockedSubTab,
}) => {
  const canMutate = hasFullAdminAccess(currentUserRole);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminArtworkStudioOverview | null>(null);
  const [config, setConfig] = useState<AdminArtworkStudioConfig | null>(null);
  const [catalogTemplates, setCatalogTemplates] = useState<CatalogTemplateItem[]>([]);
  const [workspaces, setWorkspaces] = useState<AdminWorkspaceSummary[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>(initialWorkspaceId || "");
  const [blockedTermsText, setBlockedTermsText] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [subTab, setSubTab] = useState<ArtworkAdminSubTab>(lockedSubTab || initialSubTab);

  useEffect(() => {
    if (lockedSubTab) {
      setSubTab(lockedSubTab);
    } else if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab, lockedSubTab]);

  // Workspace Studio Runner State
  const [wsLoading, setWsLoading] = useState(false);
  const [wsCapabilities, setWsCapabilities] = useState<ArtworkProviderCapabilities | null>(null);
  const [wsProjects, setWsProjects] = useState<ArtistArtworkProject[]>([]);
  const [wsQuota, setWsQuota] = useState<ArtistArtworkQuotaSummary | null>(null);
  const [wsReleases, setWsReleases] = useState<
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
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [newProjTitle, setNewProjTitle] = useState("");
  const [newProjReleaseId, setNewProjReleaseId] = useState("");
  const [newProjDirectionId, setNewProjDirectionId] = useState("");
  const [newProjRatio, setNewProjRatio] = useState<ArtworkAspectRatio>("1:1");
  const [conceptPrompt, setConceptPrompt] = useState("");
  const [moodInput, setMoodInput] = useState("");
  const [colorFocusInput, setColorFocusInput] = useState("");
  const [revisionNotesInput, setRevisionNotesInput] = useState("");
  const [studioBusy, setStudioBusy] = useState(false);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  // Admin Cover Art Brain (Brief Queue & Concept Proofs) State
  const [cabLoading, setCabLoading] = useState(false);
  const [cabBusy, setCabBusy] = useState(false);
  const [cabOverview, setCabOverview] = useState<Awaited<
    ReturnType<typeof api.adminAiIntelligence.getWorkspaceOverview>
  > | null>(null);
  const [cabSourceRequestId, setCabSourceRequestId] = useState("");
  const [cabReleaseId, setCabReleaseId] = useState("");
  const [cabReleaseTitle, setCabReleaseTitle] = useState("");
  const [cabDirectionId, setCabDirectionId] = useState("");
  const [cabMood, setCabMood] = useState("");
  const [cabPrompt, setCabPrompt] = useState("");
  const [cabInternalNotes, setCabInternalNotes] = useState("");
  const [cabPublishImmediately, setCabPublishImmediately] = useState(false);
  const [cabConfirmCredit, setCabConfirmCredit] = useState(true);

  // Content Engine Admin Tooling State
  const [ceItems, setCeItems] = useState<ContentItem[]>([]);
  const [ceGaps, setCeGaps] = useState<any[]>([]);
  const [ceSuggestions, setCeSuggestions] = useState<Partial<ContentItem>[]>([]);
  const [ceLoading, setCeLoading] = useState(false);
  const [ceBusy, setCeBusy] = useState(false);
  const [ceNewTitle, setCeNewTitle] = useState("");
  const [ceNewPlatform, setCeNewPlatform] = useState("instagram");
  const [ceNewReleaseId, setCeNewReleaseId] = useState("");
  const [ceNewHook, setCeNewHook] = useState("");
  const [ceNewCopy, setCeNewCopy] = useState("");
  const [ceNewDate, setCeNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [ceNewStatus, setCeNewStatus] = useState<"idea" | "draft" | "scheduled" | "published">("scheduled");

  // New / edit direction state
  const [editingDirId, setEditingDirId] = useState<string | null>(null);
  const [directionScope, setDirectionScope] = useState<"cover" | "identity">("cover");
  const [sampleReleaseTitle, setSampleReleaseTitle] = useState("SAMPLE");
  const [sampleArtistName, setSampleArtistName] = useState("Keedohub");
  const [sampleShowTypography, setSampleShowTypography] = useState(true);
  const [sampleFilter, setSampleFilter] = useState<"all" | "free" | "pro" | "lineart">("all");
  const [inspectedDirectionId, setInspectedDirectionId] = useState<string | null>(null);
  const [dirForm, setDirForm] = useState<{
    name: string;
    familyLabel: string;
    tagline: string;
    visualLanguage: string;
    lineworkAndShading: string;
    colorStrategy: string;
    textureNotes: string;
    avoidNotes: string;
    typographyPairing: string;
    tierAccess: "free" | "pro";
    enabled: boolean;
    swatchHexes: string;
  }>({
    name: "",
    familyLabel: "Expressive Illustration",
    tagline: "",
    visualLanguage: "",
    lineworkAndShading: "",
    colorStrategy: "",
    textureNotes: "",
    avoidNotes: "",
    typographyPairing: "editorial_bold",
    tierAccess: "free",
    enabled: true,
    swatchHexes: "#111116, #FF1E1E, #F59E0B, #E2E8F0",
  });
  const [savingDir, setSavingDir] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, catRes, wsRes] = await Promise.all([
        api.adminArtworkStudio.getOverview(),
        api.adminArtworkStudio.getCatalog().catch(() => ({
          success: true,
          directions: [],
          catalogTemplates: [],
        })),
        api.adminArtworkStudio.getWorkspaces().catch(() => ({
          success: true,
          workspaces: [],
        })),
      ]);
      setOverview(ovRes);
      setConfig(ovRes.config);
      setBlockedTermsText((ovRes.config.blockedTerms || []).join(", "));
      setCatalogTemplates(catRes.catalogTemplates || []);
      const wsList = wsRes.workspaces || [];
      setWorkspaces(wsList);
      setSelectedWorkspaceId((prev) => {
        if (initialWorkspaceId && wsList.some((w) => w.id === initialWorkspaceId)) {
          return initialWorkspaceId;
        }
        return prev && wsList.some((w) => w.id === prev) ? prev : wsList[0]?.id || "";
      });
      const defaultCoverDirs =
        ovRes.coverDirections && ovRes.coverDirections.length > 0
          ? ovRes.coverDirections
          : ovRes.directions;
      if (defaultCoverDirs.length > 0 && !newProjDirectionId) {
        setNewProjDirectionId(defaultCoverDirs[0].id);
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load Admin Studio data" });
    } finally {
      setLoading(false);
    }
  }, [newProjDirectionId, initialWorkspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialWorkspaceId) {
      setSelectedWorkspaceId(initialWorkspaceId);
    }
  }, [initialWorkspaceId]);

  const loadWorkspaceStudio = useCallback(async (wsId: string) => {
    if (!wsId) {
      setWsProjects([]);
      setWsReleases([]);
      return;
    }
    setWsLoading(true);
    try {
      const res = await api.adminArtworkStudio.getWorkspaceOverview(wsId);
      setWsCapabilities(res.capabilities);
      setWsProjects(res.projects || []);
      setWsQuota(res.quota);
      setWsReleases(res.releases || []);
      setActiveProjectId((prev) =>
        prev && (res.projects || []).some((p) => p.id === prev)
          ? prev
          : res.projects?.[0]?.id || ""
      );
      if (!newProjReleaseId && res.releases?.[0]?.id) {
        setNewProjReleaseId(res.releases[0].id);
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Unable to load workspace artwork projects" });
    } finally {
      setWsLoading(false);
    }
  }, [newProjReleaseId]);

  const loadContentEngineForWorkspace = useCallback(async (wsId: string) => {
    if (!wsId) {
      setCeItems([]);
      setCeGaps([]);
      return;
    }
    setCeLoading(true);
    try {
      const [itemsRes, gapsRes] = await Promise.all([
        api.adminContentEngine.getWorkspaceItems(wsId),
        api.adminContentEngine.getContentGaps(wsId),
      ]);
      setCeItems(itemsRes.contentItems || []);
      setCeGaps(gapsRes.gaps || []);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Unable to load workspace Content Engine data" });
    } finally {
      setCeLoading(false);
    }
  }, []);

  const loadCoverArtBrainForWorkspace = useCallback(async (wsId: string) => {
    if (!wsId) {
      setCabOverview(null);
      return;
    }
    setCabLoading(true);
    try {
      const res = await api.adminAiIntelligence.getWorkspaceOverview(wsId);
      setCabOverview(res);
      if (res.directions?.[0]?.id && !cabDirectionId) {
        setCabDirectionId(res.directions[0].id);
      }
      if (res.releases?.[0] && !cabReleaseId) {
        setCabReleaseId(res.releases[0].id);
        setCabReleaseTitle((prev) => prev || res.releases[0].title);
      }
    } catch {
      // keep silent if intelligence overview is unavailable
    } finally {
      setCabLoading(false);
    }
  }, [cabDirectionId, cabReleaseId]);

  useEffect(() => {
    if (selectedWorkspaceId) {
      void loadWorkspaceStudio(selectedWorkspaceId);
      void loadContentEngineForWorkspace(selectedWorkspaceId);
      void loadCoverArtBrainForWorkspace(selectedWorkspaceId);
    }
  }, [selectedWorkspaceId, loadWorkspaceStudio, loadContentEngineForWorkspace, loadCoverArtBrainForWorkspace]);

  const activeProject = useMemo(
    () => wsProjects.find((p) => p.id === activeProjectId) || wsProjects[0] || null,
    [wsProjects, activeProjectId]
  );

  useEffect(() => {
    if (!activeProject) return;
    setConceptPrompt(activeProject.brief?.concept || "");
    setMoodInput(activeProject.brief?.mood || "");
    setColorFocusInput(activeProject.brief?.colorFocus || "");
  }, [activeProject?.id]);

  // --- Admin Studio Handlers ---
  const handleCreateAdminProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !selectedWorkspaceId) return;
    setStudioBusy(true);
    try {
      const linkedRelease = wsReleases.find((r) => r.id === newProjReleaseId);
      const res = await api.adminArtworkStudio.createProject(selectedWorkspaceId, {
        title:
          newProjTitle.trim() ||
          (linkedRelease ? `${linkedRelease.title} — Cover Concept` : "New Cover Project"),
        releaseId: newProjReleaseId || undefined,
        visualDirectionId: newProjDirectionId || overview?.directions[0]?.id,
        aspectRatio: newProjRatio,
        brief: {
          concept: conceptPrompt.trim() || undefined,
          mood: moodInput.trim() || undefined,
          colorFocus: colorFocusInput.trim() || undefined,
        },
      });
      setNewProjTitle("");
      setActiveProjectId(res.project.id);
      setNotice({ type: "success", text: `Created artwork project "${res.project.title}".` });
      await loadWorkspaceStudio(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to create artwork project" });
    } finally {
      setStudioBusy(false);
    }
  };

  const handleGenerateArtworkConcept = async (parentRevisionId?: string) => {
    if (!canMutate || !selectedWorkspaceId || !activeProject) return;
    setStudioBusy(true);
    try {
      const res = await api.adminArtworkStudio.generateConcept(selectedWorkspaceId, activeProject.id, {
        visualDirectionId: activeProject.visualDirectionId,
        aspectRatio: activeProject.aspectRatio,
        mood: moodInput.trim() || undefined,
        colorFocus: colorFocusInput.trim() || undefined,
        concept: conceptPrompt.trim() || undefined,
        parentRevisionId,
        revisionNotes: parentRevisionId ? revisionNotesInput.trim() || undefined : undefined,
      });
      setNotice({
        type: "success",
        text: `Generated artwork revision v${res.revision?.versionNumber || "new"} cleanly.`,
      });
      setRevisionNotesInput("");
      await loadWorkspaceStudio(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Artwork generation failed" });
    } finally {
      setStudioBusy(false);
    }
  };

  const handleUploadReference = async (file: File) => {
    if (!canMutate || !selectedWorkspaceId || !activeProject) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      setStudioBusy(true);
      try {
        await api.adminArtworkStudio.uploadReference(selectedWorkspaceId, activeProject.id, {
          dataUrl,
          fileName: file.name,
          purpose: "style",
          likenessConsentGranted: false,
        });
        setNotice({ type: "success", text: `Uploaded reference "${file.name}".` });
        await loadWorkspaceStudio(selectedWorkspaceId);
      } catch (err: any) {
        setNotice({ type: "error", text: err?.message || "Failed to upload reference" });
      } finally {
        setStudioBusy(false);
        if (refInputRef.current) refInputRef.current.value = "";
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApproveAndApplyCover = async (revisionId: string, applyToRelease: boolean) => {
    if (!canMutate || !selectedWorkspaceId || !activeProject) return;
    setStudioBusy(true);
    try {
      await api.adminArtworkStudio.approveRevision(selectedWorkspaceId, activeProject.id, revisionId);
      const targetReleaseId = activeProject.releaseId || newProjReleaseId || wsReleases[0]?.id;
      const saved = await api.adminArtworkStudio.saveToLibrary(
        selectedWorkspaceId,
        activeProject.id,
        {
          revisionId,
          name: `${activeProject.title} — Approved Master`,
          format: "png",
          targetResolution: "3000x3000",
          cleanTextFree: false,
          applyToRelease: Boolean(applyToRelease && targetReleaseId),
          releaseId: applyToRelease ? targetReleaseId : undefined,
        }
      );
      setNotice({
        type: "success",
        text: saved.release
          ? `Approved, saved (${saved.exportedDimensions}), and applied to release "${saved.release.title}".`
          : `Approved and dropped (${saved.exportedDimensions}) into artist's Cover Vault for release selection.`,
      });
      await loadWorkspaceStudio(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Unable to approve and save artwork" });
    } finally {
      setStudioBusy(false);
    }
  };

  const handleExportMasterFile = async (revisionId: string) => {
    if (!canMutate || !selectedWorkspaceId || !activeProject) return;
    setStudioBusy(true);
    try {
      const res = await api.adminArtworkStudio.exportMaster(selectedWorkspaceId, activeProject.id, {
        revisionId,
        format: "png",
        targetResolution: "3000x3000",
        cleanTextFree: false,
      });
      const a = document.createElement("a");
      a.href = res.imageDataUrl;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setNotice({ type: "success", text: `Exported ${res.fileName}.` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Export failed" });
    } finally {
      setStudioBusy(false);
    }
  };

  // --- Admin Cover Art Brain Handlers ---
  const handleAdminGenerateCoverBrief = async () => {
    if (!canMutate || !selectedWorkspaceId) return;
    const title = cabReleaseTitle.trim() || wsReleases.find((r) => r.id === cabReleaseId)?.title || "";
    if (!title) {
      setNotice({ type: "error", text: "Enter a release title before generating a 3-concept brief." });
      return;
    }
    setCabBusy(true);
    try {
      const res = await api.adminAiIntelligence.generateCoverBrief(selectedWorkspaceId, {
        releaseId: cabReleaseId || undefined,
        releaseTitle: title,
        moodOrTheme: cabMood.trim() || undefined,
        directionId: cabDirectionId || undefined,
        sourceRequestId: cabSourceRequestId || undefined,
        internalAdminNotes: cabInternalNotes.trim() || undefined,
        publishImmediately: cabPublishImmediately,
      });
      const firstPrompt = res.job?.briefPayload?.concepts?.[0]?.promptPreview;
      if (firstPrompt) setCabPrompt(firstPrompt);
      setNotice({
        type: "success",
        text: cabPublishImmediately
          ? "Generated 3-concept brief and published to artist."
          : "Generated 3-concept brief as internal draft.",
      });
      await loadCoverArtBrainForWorkspace(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Brief generation failed" });
    } finally {
      setCabBusy(false);
    }
  };

  const handleAdminGenerateCoverConcept = async () => {
    if (!canMutate || !selectedWorkspaceId) return;
    const title = cabReleaseTitle.trim() || wsReleases.find((r) => r.id === cabReleaseId)?.title || "";
    if (!title || !cabPrompt.trim()) {
      setNotice({ type: "error", text: "Enter a release title and concept prompt first." });
      return;
    }
    setCabBusy(true);
    try {
      await api.adminAiIntelligence.generateCoverConcept(selectedWorkspaceId, {
        releaseId: cabReleaseId || undefined,
        releaseTitle: title,
        prompt: cabPrompt.trim(),
        directionId: cabDirectionId || undefined,
        aspectRatio: "1:1",
        confirmCreditUsage: cabConfirmCredit,
        sourceRequestId: cabSourceRequestId || undefined,
        internalAdminNotes: cabInternalNotes.trim() || undefined,
        publishImmediately: cabPublishImmediately,
      });
      setNotice({
        type: "success",
        text: cabPublishImmediately
          ? "Generated cover concept proof and published to artist."
          : "Generated private cover concept proof draft (review and publish when ready).",
      });
      await loadCoverArtBrainForWorkspace(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Concept proof generation failed" });
    } finally {
      setCabBusy(false);
    }
  };

  const handlePublishIntelligenceJob = async (jobId: string) => {
    if (!canMutate || !selectedWorkspaceId) return;
    setCabBusy(true);
    try {
      await api.adminAiIntelligence.publishJob(selectedWorkspaceId, jobId);
      setNotice({ type: "success", text: "Published proposal to artist's Cover Art Studio." });
      await loadCoverArtBrainForWorkspace(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to publish job" });
    } finally {
      setCabBusy(false);
    }
  };

  // --- Content Engine Admin Handlers ---
  const handleGenerateOpportunityBatch = async () => {
    if (!canMutate || !selectedWorkspaceId) return;
    setCeBusy(true);
    try {
      const res = await api.adminContentEngine.generateOpportunityBatch(selectedWorkspaceId, {
        releaseId: ceNewReleaseId || undefined,
        platform: ceNewPlatform,
        count: 4,
      });
      setCeSuggestions(res.suggestions || []);
      setNotice({
        type: "success",
        text: `Generated ${res.suggestions?.length || 0} structured content suggestions.`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to generate content suggestions" });
    } finally {
      setCeBusy(false);
    }
  };

  const handleCreateAdminContentItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !selectedWorkspaceId || !ceNewTitle.trim()) return;
    setCeBusy(true);
    try {
      const rel = wsReleases.find((r) => r.id === ceNewReleaseId);
      await api.adminContentEngine.createItem(selectedWorkspaceId, {
        title: ceNewTitle.trim(),
        platform: ceNewPlatform as any,
        contentType: "Promotional Asset",
        releaseId: rel?.id || undefined,
        releaseTitle: rel?.title || undefined,
        scheduledDate: ceNewDate,
        status: ceNewStatus,
        priority: "HIGH",
        hook: ceNewHook.trim() || undefined,
        copy: ceNewCopy.trim() || undefined,
      });
      setCeNewTitle("");
      setCeNewHook("");
      setCeNewCopy("");
      setNotice({
        type: "success",
        text: "Promotional item saved and exposed to Promotion & Deliverables when scheduled/published.",
      });
      await loadContentEngineForWorkspace(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to create content item" });
    } finally {
      setCeBusy(false);
    }
  };

  const handleAcceptSuggestion = async (s: Partial<ContentItem>) => {
    if (!canMutate || !selectedWorkspaceId) return;
    setCeBusy(true);
    try {
      await api.adminContentEngine.createItem(selectedWorkspaceId, {
        ...s,
        status: "scheduled",
      });
      setCeSuggestions((prev) => prev.filter((item) => item.title !== s.title));
      setNotice({ type: "success", text: `Published "${s.title}" to Promotion & Deliverables.` });
      await loadContentEngineForWorkspace(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save suggestion" });
    } finally {
      setCeBusy(false);
    }
  };

  const handleDeleteContentItem = async (itemId: string) => {
    if (!canMutate || !selectedWorkspaceId) return;
    setCeBusy(true);
    try {
      await api.adminContentEngine.deleteItem(selectedWorkspaceId, itemId);
      setNotice({ type: "success", text: "Content item removed." });
      await loadContentEngineForWorkspace(selectedWorkspaceId);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Unable to remove item" });
    } finally {
      setCeBusy(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !config) return;
    setSavingConfig(true);
    try {
      const blockedTerms = blockedTermsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.adminArtworkStudio.updateConfig({
        ...config,
        blockedTerms,
      });
      setConfig(res.config);
      setNotice({ type: "success", text: "Admin Artwork Studio engine settings saved." });
      await loadData();
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save engine settings" });
    } finally {
      setSavingConfig(false);
    }
  };

  const selectDirectionForEdit = (dir: IllustratedVisualDirection) => {
    setEditingDirId(dir.id);
    setDirForm({
      name: dir.name,
      familyLabel: dir.familyLabel,
      tagline: dir.tagline,
      visualLanguage: dir.visualLanguage,
      lineworkAndShading: dir.lineworkAndShading,
      colorStrategy: dir.colorStrategy,
      textureNotes: dir.textureNotes,
      avoidNotes: dir.avoidNotes,
      typographyPairing: dir.typographyPairing || "editorial_bold",
      tierAccess: dir.tierAccess,
      enabled: dir.enabled,
      swatchHexes: dir.swatchHexes.join(", "),
    });
  };

  const resetDirForm = () => {
    setEditingDirId(null);
    setDirForm({
      name: "",
      familyLabel: "Expressive Illustration",
      tagline: "",
      visualLanguage: "",
      lineworkAndShading: "",
      colorStrategy: "",
      textureNotes: "",
      avoidNotes: "",
      typographyPairing: "editorial_bold",
      tierAccess: "free",
      enabled: true,
      swatchHexes: "#111116, #FF1E1E, #F59E0B, #E2E8F0",
    });
  };

  const handleSaveDirection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setSavingDir(true);
    try {
      const swatchHexes = dirForm.swatchHexes
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^#[0-9a-fA-F]{3,6}$/.test(s))
        .slice(0, 4);
      const payload: Partial<IllustratedVisualDirection> = {
        name: dirForm.name,
        familyLabel: dirForm.familyLabel,
        tagline: dirForm.tagline,
        visualLanguage: dirForm.visualLanguage,
        lineworkAndShading: dirForm.lineworkAndShading,
        colorStrategy: dirForm.colorStrategy,
        textureNotes: dirForm.textureNotes,
        avoidNotes: dirForm.avoidNotes,
        typographyPairing: dirForm.typographyPairing,
        tierAccess: dirForm.tierAccess,
        enabled: dirForm.enabled,
        swatchHexes: swatchHexes.length >= 2 ? swatchHexes : undefined,
      };
      if (editingDirId) {
        await api.adminArtworkStudio.updateDirection(editingDirId, payload);
        setNotice({ type: "success", text: `Updated direction "${dirForm.name}".` });
      } else {
        const res = await api.adminArtworkStudio.createDirection(payload);
        setEditingDirId(res.direction.id);
        setNotice({ type: "success", text: `Created direction "${res.direction.name}".` });
      }
      await loadData();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save direction" });
    } finally {
      setSavingDir(false);
    }
  };

  const handleModerate = async (
    projectId: string,
    revisionId: string,
    moderationStatus: "clear" | "flagged" | "approved",
    moderationNote?: string
  ) => {
    if (!canMutate) return;
    try {
      await api.adminArtworkStudio.moderateRevision(projectId, revisionId, {
        moderationStatus,
        moderationNote,
      });
      setNotice({ type: "success", text: `Revision marked as ${moderationStatus.toUpperCase()}.` });
      await loadData();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Moderation update failed" });
    }
  };

  if (loading || !overview || !config) {
    return <AdminTableSkeleton rows={5} />;
  }

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-theme-accent font-bold">
            <Palette className="w-3.5 h-3.5" />
            <span>INTERNAL ADMIN PRODUCTION STUDIO</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-theme-main">
            Artwork Studio, Master Creative Catalog &amp; Content Engine
          </h2>
          <p className="text-xs text-theme-muted max-w-2xl">
            Produce artist cover artwork, manage the master Creative Catalog, and orchestrate promotional content tooling exclusively from Admin HQ.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 tabular-nums">
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Provider</div>
            <div
              className={`text-xs font-bold mt-0.5 ${
                overview.capabilities.configured ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {overview.capabilities.configured ? "Configured" : "Not Configured"}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Workspaces</div>
            <div className="font-mono text-base font-bold text-theme-main">{workspaces.length}</div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Projects</div>
            <div className="font-mono text-base font-bold text-theme-main">
              {overview.stats.totalProjects}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Catalog Templates</div>
            <div className="font-mono text-base font-bold text-theme-main">
              {catalogTemplates.length}
            </div>
          </div>
        </div>
      </div>

      {!canMutate && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Support role has read-only access to Internal Studio &amp; Content Tooling.</span>
        </div>
      )}

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.type === "error"
              ? "border-red-500/40 bg-red-500/10 text-red-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Workspace Selector + Sub-navigation */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {!lockedSubTab ? (
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "studio", label: "Artwork Engine" },
                { id: "catalog", label: `Catalog (${catalogTemplates.length})` },
                ...(!hideContentEngineTab
                  ? ([{ id: "content-engine", label: "Content Engine" }] as const)
                  : []),
                {
                  id: "directions",
                  label: `Cover & Identity Samples (${(overview.coverDirections?.length || 0) + overview.directions.length})`,
                },
                { id: "config", label: "Provider & Safety" },
                { id: "moderation", label: `Moderation (${overview.moderationQueue.length})` },
                { id: "logs", label: `Logs (${overview.recentUsageLogs.length})` },
              ] as Array<{ id: ArtworkAdminSubTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  subTab === t.id
                    ? "bg-theme-accent text-white border-transparent"
                    : "border-theme-main bg-theme-card text-theme-muted hover:text-theme-main"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs font-semibold text-theme-muted">
            Artist Content Studio — Managed Production, Delivery &amp; Performance
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {workspaces.length > 0 && (
            <select
              value={selectedWorkspaceId}
              onChange={(e) => setSelectedWorkspaceId(e.target.value)}
              className="rounded-lg border border-theme-main bg-theme-card px-3 py-1.5 text-xs text-theme-main"
              aria-label="Target artist workspace"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.artistName} ({ws.releaseCount} rel · {ws.projectCount} art)
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-theme-main px-3 py-1.5 text-xs font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 1. WORKSPACE ARTWORK PRODUCTION RUNNER */}
      {subTab === "studio" && (
        <div className="space-y-4">
          <input
            ref={refInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadReference(f);
            }}
          />

          {!selectedWorkspaceId ? (
            <div className="rounded-2xl border border-theme-main bg-theme-card p-6 text-xs text-theme-muted">
              No artist workspaces found yet.
            </div>
          ) : wsLoading ? (
            <AdminTableSkeleton rows={4} />
          ) : (
            <div className="space-y-5">
              {/* ADMIN COVER ART BRAIN — BRIEF QUEUE & CONCEPT STUDIO */}
              <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-theme-accent font-bold">
                      Cover Art Brain · Admin Creative Production
                    </p>
                    <h3 className="text-sm font-bold text-theme-main">
                      Artist Cover Requests, Concept Briefs &amp; Published Artwork Proofs
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-theme-muted">
                    <span>
                      Briefs:{" "}
                      <strong className={cabOverview?.capabilities.textBriefsConfigured ? "text-emerald-400" : "text-amber-400"}>
                        {cabOverview?.capabilities.textBriefsConfigured ? "Active" : "Fallback"}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>
                      Images:{" "}
                      <strong className={cabOverview?.capabilities.imageGenerationConfigured ? "text-emerald-400" : "text-amber-400"}>
                        {cabOverview?.capabilities.imageGenerationConfigured ? "Active" : "Not Configured"}
                      </strong>
                    </span>
                  </div>
                </div>

                {canMutate && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-xl border border-theme-main bg-theme-main p-4">
                    <div className="lg:col-span-6 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={cabReleaseId}
                          onChange={(e) => {
                            setCabReleaseId(e.target.value);
                            const rel = (cabOverview?.releases || wsReleases).find((r) => r.id === e.target.value);
                            if (rel) setCabReleaseTitle(rel.title);
                          }}
                          className="rounded-lg border border-theme-main bg-theme-card px-2.5 py-1.5 text-xs text-theme-main"
                        >
                          <option value="">Standalone / Custom Release</option>
                          {(cabOverview?.releases || wsReleases).map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.title}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={cabReleaseTitle}
                          onChange={(e) => setCabReleaseTitle(e.target.value)}
                          placeholder="Release title *"
                          className="rounded-lg border border-theme-main bg-theme-card px-2.5 py-1.5 text-xs text-theme-main"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={cabDirectionId}
                          onChange={(e) => setCabDirectionId(e.target.value)}
                          className="rounded-lg border border-theme-main bg-theme-card px-2.5 py-1.5 text-xs text-theme-main"
                        >
                          {(cabOverview?.directions || []).map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={cabSourceRequestId}
                          onChange={(e) => setCabSourceRequestId(e.target.value)}
                          className="rounded-lg border border-theme-main bg-theme-card px-2.5 py-1.5 text-xs text-theme-main"
                        >
                          <option value="">No linked artist request</option>
                          {(cabOverview?.jobs || [])
                            .filter((j) => j.serviceId === "ci_cover_art_request")
                            .map((req) => (
                              <option key={req.id} value={req.id}>
                                Request: {req.title}
                              </option>
                            ))}
                        </select>
                      </div>

                      <input
                        type="text"
                        value={cabMood}
                        onChange={(e) => setCabMood(e.target.value)}
                        placeholder="Mood / art direction notes..."
                        className="w-full rounded-lg border border-theme-main bg-theme-card px-2.5 py-1.5 text-xs text-theme-main"
                      />

                      <input
                        type="text"
                        value={cabInternalNotes}
                        onChange={(e) => setCabInternalNotes(e.target.value)}
                        placeholder="Internal Admin Notes (strictly hidden from artist)..."
                        className="w-full rounded-lg border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-xs text-theme-main"
                      />
                    </div>

                    <div className="lg:col-span-6 space-y-2.5">
                      <textarea
                        rows={3}
                        value={cabPrompt}
                        onChange={(e) => setCabPrompt(e.target.value)}
                        placeholder="Concept image prompt (select from generated 3-concept brief or write custom prompt)..."
                        className="w-full rounded-lg border border-theme-main bg-theme-card px-2.5 py-1.5 text-xs text-theme-main"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-theme-muted">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cabPublishImmediately}
                            onChange={(e) => setCabPublishImmediately(e.target.checked)}
                          />
                          <span>Publish directly to artist</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cabConfirmCredit}
                            onChange={(e) => setCabConfirmCredit(e.target.checked)}
                          />
                          <span>Confirm credit usage</span>
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={cabBusy}
                          onClick={() => void handleAdminGenerateCoverBrief()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-theme-main bg-theme-card px-3 py-1.5 text-xs font-bold text-theme-main hover:border-[var(--accent-color)] cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-theme-accent" />
                          <span>Generate 3-Concept Brief</span>
                        </button>
                        <button
                          type="button"
                          disabled={cabBusy || !cabConfirmCredit}
                          onClick={() => void handleAdminGenerateCoverConcept()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Generate Concept Proof</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {cabLoading ? (
                  <p className="text-xs text-theme-muted">Loading Cover Art Brain jobs…</p>
                ) : (cabOverview?.jobs || []).length === 0 ? (
                  <p className="text-xs text-theme-muted">
                    No artist cover briefs or Cover Art Brain drafts in this workspace yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(cabOverview?.jobs || []).slice(0, 8).map((job: any) => (
                      <div
                        key={job.id}
                        className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-theme-main truncate">{job.title}</div>
                            <div className="text-[10px] font-mono text-theme-muted">
                              {job.serviceId === "ci_cover_art_request"
                                ? "Artist Brief Request"
                                : job.publishedToArtist
                                ? `Published · ${job.approvalStatus}`
                                : "Internal Draft (Hidden from Artist)"}
                            </div>
                          </div>
                          {canMutate &&
                            job.serviceId !== "ci_cover_art_request" &&
                            !job.publishedToArtist &&
                            job.status === "completed" && (
                              <button
                                type="button"
                                disabled={cabBusy}
                                onClick={() => void handlePublishIntelligenceJob(job.id)}
                                className="rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer shrink-0"
                              >
                                Publish to Artist
                              </button>
                            )}
                        </div>

                        {job.privateAsset?.storageKey && (
                          <AdminRevisionThumbnail
                            fileUrl={`/api/admin/ai-intelligence/assets/${encodeURIComponent(
                              selectedWorkspaceId
                            )}/${encodeURIComponent(job.privateAsset.storageKey)}`}
                            alt={job.title}
                            className="w-24 h-24 rounded-lg object-cover border border-theme-main"
                          />
                        )}
                        {job.referenceAsset?.storageKey && (
                          <AdminRevisionThumbnail
                            fileUrl={`/api/admin/ai-intelligence/assets/${encodeURIComponent(
                              selectedWorkspaceId
                            )}/${encodeURIComponent(job.referenceAsset.storageKey)}`}
                            alt="Artist reference"
                            className="w-20 h-20 rounded-lg object-cover border border-theme-main"
                          />
                        )}

                        {job.briefPayload?.concepts && (
                          <div className="flex flex-wrap gap-1.5">
                            {job.briefPayload.concepts.map((c: any, idx: number) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setCabPrompt(c.promptPreview || "");
                                  if (c.directionId) setCabDirectionId(c.directionId);
                                }}
                                className="rounded border border-theme-main bg-theme-card px-2 py-1 text-[10px] text-theme-text hover:border-[var(--accent-color)] cursor-pointer"
                              >
                                Use &ldquo;{c.title}&rdquo;
                              </button>
                            ))}
                          </div>
                        )}

                        {job.internalAdminNotes && (
                          <div className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1">
                            Internal Note: {job.internalAdminNotes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left: Projects + New Project Creator */}
              <div className="xl:col-span-5 space-y-4">
                <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                      Workspace Projects ({wsProjects.length})
                    </h3>
                    {wsQuota && (
                      <span className="text-[10px] font-mono text-theme-muted">
                        Daily: {wsQuota.dailyRequestsUsed}/{wsQuota.dailyThrottleLimit}
                      </span>
                    )}
                  </div>

                  {wsProjects.length === 0 ? (
                    <p className="text-xs text-theme-muted">
                      No artwork projects in this workspace yet. Create one below.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {wsProjects.map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => setActiveProjectId(proj.id)}
                          className={`w-full text-left rounded-xl border p-3 space-y-1 cursor-pointer ${
                            activeProject?.id === proj.id
                              ? "border-[var(--accent-color)] bg-theme-main"
                              : "border-theme-main bg-theme-main/50 hover:border-zinc-600"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-theme-main truncate">
                              {proj.title}
                            </span>
                            <span className="text-[10px] font-mono uppercase text-theme-muted">
                              {proj.revisions.length} rev · {proj.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-theme-muted">
                            {proj.aspectRatio} · {proj.visualDirectionId}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {canMutate && (
                  <form
                    onSubmit={handleCreateAdminProject}
                    className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3"
                  >
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                      Create Artwork Project for Workspace
                    </h4>
                    <input
                      type="text"
                      value={newProjTitle}
                      onChange={(e) => setNewProjTitle(e.target.value)}
                      placeholder="Project title (e.g. Debut Single Cover)..."
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newProjReleaseId}
                        onChange={(e) => setNewProjReleaseId(e.target.value)}
                        className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                      >
                        <option value="">General Artwork</option>
                        {wsReleases.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newProjRatio}
                        onChange={(e) => setNewProjRatio(e.target.value as ArtworkAspectRatio)}
                        className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                      >
                        <option value="1:1">1:1 Square Cover</option>
                        <option value="9:16">9:16 Vertical Motion</option>
                        <option value="16:9">16:9 Press Banner</option>
                        <option value="4:5">4:5 Social Card</option>
                      </select>
                    </div>
                    <select
                      value={newProjDirectionId}
                      onChange={(e) => setNewProjDirectionId(e.target.value)}
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                    >
                      {(overview.coverDirections || []).length > 0 && (
                        <optgroup label="Release Cover Art Directions (8)">
                          {(overview.coverDirections || []).map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name} ({d.tierAccess})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Illustrated Visual Identity Styles (15)">
                        {overview.directions.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.tierAccess})
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <button
                      type="submit"
                      disabled={studioBusy}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Studio Project</span>
                    </button>
                  </form>
                )}
              </div>

              {/* Right: Active Project Generation, References & Revisions */}
              <div className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
                {!activeProject ? (
                  <p className="text-xs text-theme-muted">
                    Select or create a workspace artwork project on the left to begin production.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-main pb-3">
                      <div>
                        <p className="text-[10px] font-mono uppercase text-theme-accent font-bold">
                          Active Project · {activeProject.status}
                        </p>
                        <h3 className="text-base font-bold text-theme-main">
                          {activeProject.title}
                        </h3>
                      </div>
                      {canMutate && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => refInputRef.current?.click()}
                            disabled={studioBusy}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs font-semibold text-theme-main cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Add Reference ({activeProject.references.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleGenerateArtworkConcept()}
                            disabled={studioBusy || !wsCapabilities?.configured}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{studioBusy ? "Generating..." : "Generate Concept"}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {!wsCapabilities?.configured && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>
                          Image provider key is not configured in this environment. You can still organize projects and creative briefs here.
                        </span>
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-theme-muted mb-1">
                          Mood / Emotion
                        </label>
                        <input
                          type="text"
                          value={moodInput}
                          onChange={(e) => setMoodInput(e.target.value)}
                          placeholder="e.g. Moody noir dusk, golden warmth..."
                          className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-theme-muted mb-1">
                          Color Focus
                        </label>
                        <input
                          type="text"
                          value={colorFocusInput}
                          onChange={(e) => setColorFocusInput(e.target.value)}
                          placeholder="e.g. Charcoal, cobalt, warm ochre"
                          className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-theme-muted mb-1">
                        Concept &amp; Scene Direction
                      </label>
                      <textarea
                        rows={2}
                        value={conceptPrompt}
                        onChange={(e) => setConceptPrompt(e.target.value)}
                        placeholder="Describe scene framing, focal subject, and composition..."
                        className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main"
                      />
                    </div>

                    {/* Generated Revisions */}
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                        Revisions ({activeProject.revisions.length})
                      </h4>
                      {activeProject.revisions.length === 0 ? (
                        <p className="text-xs text-theme-muted">
                          No concepts generated for this project yet.
                        </p>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-3">
                          {activeProject.revisions.map((rev) => (
                            <div
                              key={rev.id}
                              className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-2.5"
                            >
                              <AdminRevisionThumbnail
                                fileUrl={rev.fileUrl}
                                alt={`${activeProject.title} v${rev.versionNumber}`}
                                className="w-full aspect-square rounded-lg object-cover border border-theme-main"
                              />
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-theme-main">
                                  v{rev.versionNumber} · {rev.width}×{rev.height}
                                </span>
                                <span className="text-[10px] font-mono uppercase text-theme-muted">
                                  {rev.moderationStatus}
                                </span>
                              </div>
                              {canMutate && (
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    disabled={studioBusy}
                                    onClick={() => void handleApproveAndApplyCover(rev.id, true)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Approve &amp; Apply Cover</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={studioBusy}
                                    onClick={() => void handleApproveAndApplyCover(rev.id, false)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                                    title="Save standalone music cover art so the artist can pick it when creating a release"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>Drop to Cover Vault</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={studioBusy}
                                    onClick={() => void handleExportMasterFile(rev.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-theme-main bg-theme-card px-2.5 py-1 text-[11px] font-semibold text-theme-main cursor-pointer"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>3000px PNG</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. MASTER CREATIVE CATALOG (ADMIN-ONLY) */}
      {subTab === "catalog" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                  <Layers className="w-4 h-4 text-theme-accent" />
                  <span>Master Creative Catalog Templates</span>
                </h3>
                <p className="text-xs text-theme-muted">
                  Canonical deliverable specs and visual production packages used by internal staff when fulfilling artist requests.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {catalogTemplates.map((tpl) => {
                const isPublished = tpl.published !== false;
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border p-4 space-y-2.5 flex flex-col justify-between ${
                      isPublished
                        ? "border-theme-main bg-theme-main"
                        : "border-border/50 bg-theme-main/40 opacity-75"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                        <span className="font-bold text-theme-accent">{tpl.category.replace(/_/g, " ")}</span>
                        <span className="text-theme-muted">
                          {isPublished ? "Published" : "Hidden"} · {tpl.tierAccess} ·{" "}
                          {(tpl as any).accessType === "included_in_membership"
                            ? "Included Tool"
                            : "Studio Service"}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-theme-main">{tpl.title}</h4>
                      <p className="text-[11px] text-theme-muted leading-relaxed">{tpl.description}</p>
                      <p className="text-[10px] font-mono text-theme-muted">
                        Spec: {tpl.deliverableFormat} · {tpl.estimatedTurnaround}
                      </p>
                    </div>
                    {canMutate && (
                      <div className="pt-2 border-t border-theme-main/60 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.adminArtworkStudio.updateCatalogItem(tpl.id, {
                                published: !isPublished,
                              });
                              if (res.catalogTemplates) setCatalogTemplates(res.catalogTemplates);
                              setNotice({
                                type: "success",
                                text: `${tpl.title} is now ${!isPublished ? "published to artists" : "hidden from artists"}.`,
                              });
                            } catch (err: any) {
                              setNotice({ type: "error", text: err?.message || "Failed to update product visibility" });
                            }
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                            isPublished
                              ? "bg-amber-500/15 text-amber-400 hover:bg-amber-500/25"
                              : "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                          }`}
                        >
                          {isPublished ? "Hide from Artists" : "Publish to Artists"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextTier = tpl.tierAccess === "pro" ? "free" : "pro";
                            try {
                              const res = await api.adminArtworkStudio.updateCatalogItem(tpl.id, {
                                tierAccess: nextTier,
                              });
                              if (res.catalogTemplates) setCatalogTemplates(res.catalogTemplates);
                            } catch (err: any) {
                              setNotice({ type: "error", text: err?.message || "Failed to update tier access" });
                            }
                          }}
                          className="rounded-lg border border-theme-main px-2.5 py-1 text-[11px] font-mono uppercase text-theme-muted hover:text-theme-main cursor-pointer"
                        >
                          Tier: {tpl.tierAccess}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Artist Workspace Artist Content Studio Access Control */}
          <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
                  <Lock className="w-4 h-4 text-theme-accent" />
                  <span>Artist Content Studio Access Approvals</span>
                </h3>
                <p className="text-xs text-theme-muted">
                  Enable Artist Content Studio for individual artist workspaces or override access per service. Membership tier eligibility is enforced automatically on the server.
                </p>
              </div>
              <span className="text-[11px] font-mono text-theme-muted">
                {workspaces.length} workspace{workspaces.length === 1 ? "" : "s"}
              </span>
            </div>

            {workspaces.length === 0 ? (
              <p className="text-xs text-theme-muted">No artist workspaces found.</p>
            ) : (
              <div className="space-y-3">
                {workspaces.map((ws) => {
                  const access = ws.evergreenAccess || {
                    engineApproved: false,
                    approvedProductIds: [],
                    revokedProductIds: [],
                  };
                  const tier =
                    ws.effectiveTier === "premier"
                      ? "premier"
                      : ws.effectiveTier === "pro"
                      ? "pro"
                      : "free";
                  return (
                    <div
                      key={ws.id}
                      className="rounded-xl border border-theme-main bg-theme-main p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-theme-main truncate">
                            {ws.artistName || ws.name}
                          </p>
                          <p className="text-[10px] font-mono uppercase text-theme-muted">
                            {ws.name} · Plan: {tier} ·{" "}
                            {access.engineApproved ? "Studio Enabled" : "Studio Locked"}
                          </p>
                        </div>
                        {canMutate && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const nextApproved = !access.engineApproved;
                                const res = await api.adminArtworkStudio.updateWorkspaceEvergreenAccess(
                                  ws.id,
                                  { engineApproved: nextApproved }
                                );
                                setWorkspaces((prev) =>
                                  prev.map((row) =>
                                    row.id === ws.id
                                      ? { ...row, evergreenAccess: res.evergreenAccess }
                                      : row
                                  )
                                );
                                setNotice({
                                  type: "success",
                                  text: `${ws.name}: Artist Content Studio ${
                                    nextApproved ? "approved" : "locked"
                                  }.`,
                                });
                              } catch (err: any) {
                                setNotice({
                                  type: "error",
                                  text: err?.message || "Failed to update Artist Content Studio access",
                                });
                              }
                            }}
                            className={`rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                              access.engineApproved
                                ? "bg-amber-500/15 text-amber-400 hover:bg-amber-500/25"
                                : "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                            }`}
                          >
                            {access.engineApproved ? "Lock Studio" : "Approve Studio"}
                          </button>
                        )}
                      </div>

                      {canMutate && catalogTemplates.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-theme-main/50">
                          {catalogTemplates
                            .filter((tpl) => tpl.published !== false)
                            .map((tpl) => {
                              const explicitlyApproved = access.approvedProductIds.includes(tpl.id);
                              const explicitlyRevoked = access.revokedProductIds.includes(tpl.id);
                              const effectiveApproved = explicitlyRevoked
                                ? false
                                : access.engineApproved || explicitlyApproved;
                              return (
                                <button
                                  key={`${ws.id}-${tpl.id}`}
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const nextApprovedList = effectiveApproved
                                        ? access.approvedProductIds.filter((id) => id !== tpl.id)
                                        : Array.from(new Set([...access.approvedProductIds, tpl.id]));
                                      const nextRevokedList = effectiveApproved
                                        ? Array.from(new Set([...access.revokedProductIds, tpl.id]))
                                        : access.revokedProductIds.filter((id) => id !== tpl.id);
                                      const res =
                                        await api.adminArtworkStudio.updateWorkspaceEvergreenAccess(
                                          ws.id,
                                          {
                                            approvedProductIds: nextApprovedList,
                                            revokedProductIds: nextRevokedList,
                                          }
                                        );
                                      setWorkspaces((prev) =>
                                        prev.map((row) =>
                                          row.id === ws.id
                                            ? { ...row, evergreenAccess: res.evergreenAccess }
                                            : row
                                        )
                                      );
                                      setNotice({
                                        type: "success",
                                        text: `${tpl.title} ${
                                          effectiveApproved ? "revoked" : "approved"
                                        } for ${ws.name}.`,
                                      });
                                    } catch (err: any) {
                                      setNotice({
                                        type: "error",
                                        text: err?.message || "Failed to update product override",
                                      });
                                    }
                                  }}
                                  className={`rounded-lg px-2 py-1 text-[10px] font-mono cursor-pointer border transition-colors ${
                                    effectiveApproved
                                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                                      : "border-theme-main bg-theme-card text-theme-muted hover:text-theme-main"
                                  }`}
                                  title="Click to toggle Admin approval override for this product"
                                >
                                  {effectiveApproved ? "✓ " : "× "}
                                  {tpl.title}
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {(() => {
            const coverList =
              overview.coverDirections && overview.coverDirections.length > 0
                ? overview.coverDirections
                : overview.directions;
            return (
              <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-theme-main">
                      Release Cover Art Sample Previews ({coverList.length})
                    </h3>
                    <p className="text-[11px] text-theme-muted">
                      Music release cover art styles used by Cover Art Studio. Hand-drawn comic &amp; line-art worlds live under Visual Identity Styles ({overview.directions.length}).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab("directions")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs font-semibold text-theme-main hover:border-[var(--accent-color)] cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5 text-theme-accent" />
                    <span>Open Cover &amp; Visual Style Gallery</span>
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {coverList.map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => setInspectedDirectionId(dir.id)}
                      className="text-left rounded-xl border border-theme-main bg-theme-main p-2.5 space-y-2 hover:border-[var(--accent-color)] transition-colors cursor-pointer"
                    >
                      <div className="rounded-lg overflow-hidden">
                        <DirectionSampleCover
                          directionId={dir.id}
                          swatches={dir.swatchHexes}
                          directionName={dir.name}
                          releaseTitle={sampleReleaseTitle || "SAMPLE"}
                          artistName={sampleArtistName || "Keedohub"}
                          typographyPairing={dir.typographyPairing}
                          showTypography={sampleShowTypography}
                          sampleMode="cover_art"
                        />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-theme-main truncate">{dir.name}</p>
                        <p className="text-[10px] font-mono uppercase text-theme-muted">
                          {dir.familyLabel} · {dir.tierAccess}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 3. INTERNAL CONTENT ENGINE TOOLING */}
      {subTab === "content-engine" && (
        <div className="space-y-4">
          {canMutate && (
            <ContentStudioV2AdminSection
              selectedWorkspaceId={selectedWorkspaceId}
              selectedWorkspaceName={
                workspaces.find((w) => w.id === selectedWorkspaceId)?.artistName ||
                workspaces.find((w) => w.id === selectedWorkspaceId)?.name
              }
              onNotice={setNotice}
            />
          )}
          {!selectedWorkspaceId ? (
            <div className="rounded-2xl border border-theme-main bg-theme-card p-6 text-xs text-theme-muted">
              Select an artist workspace above to manage promotional deliverables &amp; content scheduling.
            </div>
          ) : ceLoading ? (
            <AdminTableSkeleton rows={4} />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-5 space-y-4">
                {canMutate && (
                  <form
                    onSubmit={handleCreateAdminContentItem}
                    className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                        Create Promotional Deliverable / Post
                      </h3>
                      <button
                        type="button"
                        disabled={ceBusy}
                        onClick={() => void handleGenerateOpportunityBatch()}
                        className="inline-flex items-center gap-1 rounded-lg border border-theme-main bg-theme-main px-2.5 py-1 text-[11px] font-bold text-theme-accent cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Suggest Batch</span>
                      </button>
                    </div>

                    <input
                      type="text"
                      required
                      value={ceNewTitle}
                      onChange={(e) => setCeNewTitle(e.target.value)}
                      placeholder="Deliverable / campaign item title..."
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={ceNewReleaseId}
                        onChange={(e) => setCeNewReleaseId(e.target.value)}
                        className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                      >
                        <option value="">General Campaign</option>
                        {wsReleases.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={ceNewPlatform}
                        onChange={(e) => setCeNewPlatform(e.target.value)}
                        className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                      >
                        <option value="instagram">Instagram</option>
                        <option value="tiktok">TikTok</option>
                        <option value="youtube">YouTube</option>
                        <option value="press">Press / EPK</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={ceNewDate}
                        onChange={(e) => setCeNewDate(e.target.value)}
                        className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                      />
                      <select
                        value={ceNewStatus}
                        onChange={(e) => setCeNewStatus(e.target.value as any)}
                        className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                      >
                        <option value="draft">Internal Draft (Hidden)</option>
                        <option value="scheduled">Ready / Scheduled (Artist Visible)</option>
                        <option value="published">Completed / Published</option>
                      </select>
                    </div>

                    <input
                      type="text"
                      value={ceNewHook}
                      onChange={(e) => setCeNewHook(e.target.value)}
                      placeholder="Headline / Hook..."
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />
                    <textarea
                      rows={2}
                      value={ceNewCopy}
                      onChange={(e) => setCeNewCopy(e.target.value)}
                      placeholder="Artist-facing caption / promotional copy..."
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />

                    <button
                      type="submit"
                      disabled={ceBusy}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Save Content Deliverable</span>
                    </button>
                  </form>
                )}

                {ceSuggestions.length > 0 && (
                  <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2.5">
                    <h4 className="text-xs font-mono font-bold uppercase text-theme-accent">
                      Suggested Batch ({ceSuggestions.length})
                    </h4>
                    {ceSuggestions.map((s, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-1.5 text-xs"
                      >
                        <p className="font-bold text-theme-main">{s.title}</p>
                        <p className="text-[11px] text-theme-muted">{s.hook || s.copy}</p>
                        {canMutate && (
                          <button
                            type="button"
                            disabled={ceBusy}
                            onClick={() => void handleAcceptSuggestion(s)}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Approve &amp; Schedule
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {ceGaps.length > 0 && (
                  <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2">
                    <h4 className="text-xs font-mono font-bold uppercase text-theme-muted">
                      Detected Content Gaps ({ceGaps.length})
                    </h4>
                    {ceGaps.map((g, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200"
                      >
                        <p className="font-bold">{g.title}</p>
                        <p className="text-[11px] opacity-85">{g.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                  Workspace Content &amp; Promo Schedule ({ceItems.length})
                </h3>
                {ceItems.length === 0 ? (
                  <p className="text-xs text-theme-muted">
                    No promotional content items recorded for this workspace yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {ceItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-theme-main bg-theme-main p-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase">
                            <span className="font-bold text-theme-accent">{item.platform}</span>
                            <span className="text-theme-muted">{item.status}</span>
                            {item.releaseTitle && (
                              <span className="text-theme-muted">· {item.releaseTitle}</span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-theme-main">{item.title}</p>
                          {(item.hook || item.copy) && (
                            <p className="text-[11px] text-theme-muted truncate">
                              {item.hook || item.copy}
                            </p>
                          )}
                        </div>
                        {canMutate && (
                          <button
                            type="button"
                            disabled={ceBusy}
                            onClick={() => void handleDeleteContentItem(item.id)}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 cursor-pointer shrink-0"
                            aria-label="Delete content item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. RELEASE COVER ART & ILLUSTRATED IDENTITY SAMPLES */}
      {subTab === "directions" && (() => {
        const coverDirections = overview.coverDirections || [];
        const identityDirections = overview.directions || [];
        const activeList =
          directionScope === "cover" && coverDirections.length > 0
            ? coverDirections
            : identityDirections;
        const filteredDirections = activeList.filter((dir) => {
          if (sampleFilter === "free") return dir.tierAccess === "free";
          if (sampleFilter === "pro") return dir.tierAccess === "pro";
          if (sampleFilter === "lineart" && directionScope === "identity") {
            return /line[- ]?art|hand[- ]?inked|graphic[- ]?novel|underground-hip-hop|panorama|comic/i.test(
              `${dir.id} ${dir.familyLabel} ${dir.lineworkAndShading}`
            );
          }
          return true;
        });

        const parsedEditorSwatches = dirForm.swatchHexes
          .split(",")
          .map((s) => s.trim())
          .filter((s) => /^#[0-9a-fA-F]{3,6}$/.test(s));
        const editorSwatches =
          parsedEditorSwatches.length >= 2
            ? parsedEditorSwatches
            : ["#111116", "#FF1E1E", "#F59E0B", "#E2E8F0"];

        const effectiveTitle = sampleReleaseTitle.trim() || "SAMPLE";
        const effectiveArtist = sampleArtistName.trim() || "Keedohub";

        return (
          <div className="space-y-5">
            {/* Release Cover Art (8) OR Illustrated Visual Identity (15) 1:1 Sample Gallery */}
            <div className="rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-theme-main">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDirectionScope("cover");
                      if (sampleFilter === "lineart") setSampleFilter("all");
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap ${
                      directionScope === "cover"
                        ? "bg-theme-accent text-white border-transparent"
                        : "border-theme-main bg-theme-main text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    Release Cover Art Directions ({coverDirections.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectionScope("identity")}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap ${
                      directionScope === "identity"
                        ? "bg-theme-accent text-white border-transparent"
                        : "border-theme-main bg-theme-main text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    Artist Visual Identity Styles ({identityDirections.length})
                  </button>
                </div>
                <span className="text-[11px] font-mono text-theme-muted">
                  {directionScope === "cover"
                    ? "Active in Cover Art Studio for Singles, EPs & Albums"
                    : "Active in Artist Visual Identity & Creative Identity Hub"}
                </span>
              </div>

              <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-theme-main pb-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-accent font-bold">
                    {directionScope === "cover"
                      ? `1:1 Release Cover Samples · ${coverDirections.length} Directions`
                      : `1:1 Visual Identity Samples · ${identityDirections.length} Illustrated Styles`}
                  </p>
                  <h3 className="text-base font-bold text-theme-main">
                    Sample Artwork Previews — &ldquo;{effectiveTitle}&rdquo; by {effectiveArtist}
                  </h3>
                  <p className="text-xs text-theme-muted max-w-2xl">
                    {directionScope === "cover"
                      ? "Dedicated music-industry cover treatments for singles, EPs, and albums — from high-fashion portraiture and 35mm film to brutalist Swiss sleeves."
                      : "Hand-drawn comic, underground line-art, and illustrated character styles anchored to Artist Visual Identity across Creative Identity Hub and Artist Profiles."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs">
                    <span className="text-[10px] font-mono uppercase text-theme-muted">Title</span>
                    <input
                      type="text"
                      value={sampleReleaseTitle}
                      onChange={(e) => setSampleReleaseTitle(e.target.value)}
                      placeholder="SAMPLE"
                      aria-label="Sample music title"
                      className="w-24 bg-transparent text-xs font-bold text-theme-main focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs">
                    <span className="text-[10px] font-mono uppercase text-theme-muted">Artist</span>
                    <input
                      type="text"
                      value={sampleArtistName}
                      onChange={(e) => setSampleArtistName(e.target.value)}
                      placeholder="Keedohub"
                      aria-label="Sample artist name"
                      className="w-24 bg-transparent text-xs font-bold text-theme-main focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSampleShowTypography((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      sampleShowTypography
                        ? "border-[var(--accent-color)] bg-theme-accent/15 text-theme-main"
                        : "border-theme-main bg-theme-main text-theme-muted"
                    }`}
                  >
                    {sampleShowTypography ? "Title Overlay: ON" : "Clean Art Only"}
                  </button>
                  {(sampleReleaseTitle !== "SAMPLE" || sampleArtistName !== "Keedohub" || !sampleShowTypography) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSampleReleaseTitle("SAMPLE");
                        setSampleArtistName("Keedohub");
                        setSampleShowTypography(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset SAMPLE</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All (${activeList.length})` },
                      ...(directionScope === "identity"
                        ? [
                            {
                              id: "lineart" as const,
                              label: `Hand-Drawn & Comic Ink (${
                                activeList.filter((d) =>
                                  /line[- ]?art|hand[- ]?inked|graphic[- ]?novel|underground-hip-hop|panorama|comic/i.test(
                                    `${d.id} ${d.familyLabel} ${d.lineworkAndShading}`
                                  )
                                ).length
                              })`,
                            },
                          ]
                        : []),
                      {
                        id: "free",
                        label: `Free & Pro (${activeList.filter((d) => d.tierAccess === "free").length})`,
                      },
                      {
                        id: "pro",
                        label: `Pro Only (${activeList.filter((d) => d.tierAccess === "pro").length})`,
                      },
                    ] as Array<{ id: "all" | "free" | "pro" | "lineart"; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSampleFilter(f.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        sampleFilter === f.id
                          ? "bg-theme-accent text-white border-transparent"
                          : "border-theme-main bg-theme-main text-theme-muted hover:text-theme-main"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono text-theme-muted">
                  Click any sample cover to inspect full size
                </span>
              </div>

              <div
                className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 ${
                  directionScope === "cover" ? "xl:grid-cols-4" : "xl:grid-cols-5"
                } gap-4`}
              >
                {filteredDirections.map((dir, index) => {
                  const isEditing = editingDirId === dir.id;
                  const canEditRecipe = directionScope === "identity";
                  return (
                    <div
                      key={dir.id}
                      className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2.5 transition-colors ${
                        isEditing
                          ? "border-[var(--accent-color)] bg-theme-main"
                          : "border-theme-main bg-theme-main/70 hover:border-zinc-500"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={() => setInspectedDirectionId(dir.id)}
                          className="group relative block w-full rounded-lg overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                          title={`Inspect large sample for ${dir.name}`}
                        >
                          <DirectionSampleCover
                            directionId={dir.id}
                            swatches={dir.swatchHexes}
                            directionName={dir.name}
                            releaseTitle={effectiveTitle}
                            artistName={effectiveArtist}
                            typographyPairing={dir.typographyPairing}
                            showTypography={sampleShowTypography}
                            sampleMode={directionScope === "cover" ? "cover_art" : "visual_identity"}
                          />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                            <span className="inline-flex items-center gap-1 rounded-md bg-black/80 border border-white/20 px-2.5 py-1 text-[11px] font-bold text-white">
                              <Eye className="w-3.5 h-3.5" />
                              <span>Inspect</span>
                            </span>
                          </div>
                        </button>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-theme-muted">
                            <span className="text-theme-accent font-bold">
                              {String(index + 1).padStart(2, "0")} · {dir.typographyPairing.replace(/_/g, " ")}
                            </span>
                            <span>
                              {dir.tierAccess} · {dir.enabled ? "ON" : "OFF"}
                            </span>
                          </div>
                          <h4 className="text-xs font-bold text-theme-main leading-snug">
                            {dir.name}
                          </h4>
                          <p className="text-[11px] text-theme-muted line-clamp-2 leading-relaxed">
                            {dir.tagline}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-theme-main/70 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {dir.swatchHexes.slice(0, 4).map((hex, hexIdx) => (
                            <span
                              key={hexIdx}
                              className="w-3 h-3 rounded-sm border border-white/20"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectedDirectionId(dir.id)}
                            className="rounded-md border border-theme-main px-2 py-1 text-[10px] font-semibold text-theme-main hover:border-[var(--accent-color)] cursor-pointer"
                          >
                            View
                          </button>
                          {canEditRecipe && (
                            <button
                              type="button"
                              onClick={() => selectDirectionForEdit(dir)}
                              className="rounded-md bg-theme-card border border-theme-main px-2 py-1 text-[10px] font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Direction List + Recipe Editor */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                    Illustrated Directions ({overview.directions.length})
                  </h3>
                  {canMutate && (
                    <button
                      type="button"
                      onClick={resetDirForm}
                      className="inline-flex items-center gap-1 rounded-lg bg-theme-accent px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Direction</span>
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {overview.directions.map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => selectDirectionForEdit(dir)}
                      className={`w-full text-left rounded-xl border p-2.5 flex items-center gap-3 cursor-pointer ${
                        editingDirId === dir.id
                          ? "border-[var(--accent-color)] bg-theme-main"
                          : "border-theme-main bg-theme-main/50 hover:border-zinc-600"
                      }`}
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0">
                        <DirectionSampleCover
                          directionId={dir.id}
                          swatches={dir.swatchHexes}
                          directionName={dir.name}
                          releaseTitle={effectiveTitle}
                          artistName={effectiveArtist}
                          typographyPairing={dir.typographyPairing}
                          showTypography={sampleShowTypography}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-theme-main truncate">
                            {dir.name}
                          </span>
                          <span className="text-[10px] font-mono uppercase text-theme-muted shrink-0">
                            {dir.tierAccess} · {dir.enabled ? "Enabled" : "Disabled"}
                          </span>
                        </div>
                        <p className="text-[11px] text-theme-muted truncate">{dir.tagline}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSaveDirection}
                className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-theme-main pb-3">
                  <div>
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                      {editingDirId ? `Edit Direction: ${editingDirId}` : "Create Custom Illustrated Direction"}
                    </h3>
                    <p className="text-[11px] text-theme-muted mt-0.5">
                      Live Sample Preview renders with title &ldquo;{effectiveTitle}&rdquo; and artist &ldquo;{effectiveArtist}&rdquo;.
                    </p>
                  </div>
                  <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 border border-theme-main">
                    <DirectionSampleCover
                      directionId={editingDirId || "custom-direction-preview"}
                      swatches={editorSwatches}
                      directionName={dirForm.name || "Custom Direction"}
                      releaseTitle={effectiveTitle}
                      artistName={effectiveArtist}
                      typographyPairing={dirForm.typographyPairing}
                      showTypography={sampleShowTypography}
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-theme-muted mb-1">Name</label>
                    <input
                      type="text"
                      required
                      value={dirForm.name}
                      onChange={(e) => setDirForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-theme-muted mb-1">Family Label</label>
                    <input
                      type="text"
                      value={dirForm.familyLabel}
                      onChange={(e) => setDirForm((f) => ({ ...f, familyLabel: e.target.value }))}
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-theme-muted mb-1">Tagline</label>
                  <input
                    type="text"
                    value={dirForm.tagline}
                    onChange={(e) => setDirForm((f) => ({ ...f, tagline: e.target.value }))}
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-theme-muted mb-1">
                    Visual Language Recipe
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={dirForm.visualLanguage}
                    onChange={(e) => setDirForm((f) => ({ ...f, visualLanguage: e.target.value }))}
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-theme-muted mb-1">
                      Linework &amp; Shading
                    </label>
                    <input
                      type="text"
                      value={dirForm.lineworkAndShading}
                      onChange={(e) => setDirForm((f) => ({ ...f, lineworkAndShading: e.target.value }))}
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-theme-muted mb-1">
                      Color Strategy
                    </label>
                    <input
                      type="text"
                      value={dirForm.colorStrategy}
                      onChange={(e) => setDirForm((f) => ({ ...f, colorStrategy: e.target.value }))}
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-theme-muted mb-1">
                      Texture &amp; Surface
                    </label>
                    <input
                      type="text"
                      value={dirForm.textureNotes}
                      onChange={(e) => setDirForm((f) => ({ ...f, textureNotes: e.target.value }))}
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-theme-muted mb-1">
                      Swatch Hexes (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={dirForm.swatchHexes}
                      onChange={(e) => setDirForm((f) => ({ ...f, swatchHexes: e.target.value }))}
                      className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main font-mono"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-theme-main">
                    <select
                      value={dirForm.typographyPairing}
                      onChange={(e) => setDirForm((f) => ({ ...f, typographyPairing: e.target.value }))}
                      className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs"
                    >
                      <option value="comic_display">Typography: Comic Display</option>
                      <option value="editorial_bold">Typography: Editorial Bold</option>
                      <option value="classic_serif">Typography: Classic Serif</option>
                      <option value="mono_street">Typography: Mono Street</option>
                    </select>
                    <select
                      value={dirForm.tierAccess}
                      onChange={(e) => setDirForm((f) => ({ ...f, tierAccess: e.target.value as any }))}
                      className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs"
                    >
                      <option value="free">Available on Free &amp; Pro</option>
                      <option value="pro">Restricted to Pro</option>
                    </select>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dirForm.enabled}
                        onChange={(e) => setDirForm((f) => ({ ...f, enabled: e.target.checked }))}
                      />
                      <span>Enabled</span>
                    </label>
                  </div>
                  {canMutate && (
                    <button
                      type="submit"
                      disabled={savingDir}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingDir ? "Saving..." : editingDirId ? "Save Direction" : "Create Direction"}</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* 5. PROVIDER & SAFETY CONTROLS */}
      {subTab === "config" && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4 max-w-3xl"
        >
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Active Image Model Override
              </label>
              <input
                type="text"
                value={config.preferredModel}
                onChange={(e) => setConfig((c) => (c ? { ...c, preferredModel: e.target.value } : c))}
                placeholder={overview.capabilities.model}
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Daily Workspace Throttle Limit
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={config.dailyThrottlePerWorkspace}
                onChange={(e) =>
                  setConfig((c) =>
                    c ? { ...c, dailyThrottlePerWorkspace: Number(e.target.value || 40) } : c
                  )
                }
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Max Reference Uploads per Project
              </label>
              <input
                type="number"
                min={1}
                max={8}
                value={config.maxRefUploadsPerProject}
                onChange={(e) =>
                  setConfig((c) =>
                    c ? { ...c, maxRefUploadsPerProject: Number(e.target.value || 4) } : c
                  )
                }
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Blocked Safety / Trademark Terms (Comma-Separated)
              </label>
              <input
                type="text"
                value={blockedTermsText}
                onChange={(e) => setBlockedTermsText(e.target.value)}
                placeholder="e.g. trademarked brand names, explicit terms"
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs text-theme-main pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig((c) => (c ? { ...c, enabled: e.target.checked } : c))}
              />
              <span>Enable Internal Artwork Studio Engine</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.allowReferenceUpload}
                onChange={(e) =>
                  setConfig((c) => (c ? { ...c, allowReferenceUpload: e.target.checked } : c))
                }
              />
              <span>Allow Private Reference Image Uploads</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.allowFreeTierGeneration}
                onChange={(e) =>
                  setConfig((c) => (c ? { ...c, allowFreeTierGeneration: e.target.checked } : c))
                }
              />
              <span>Allow Artist Free Tier Entitlements</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.requireModerationBeforePublic}
                onChange={(e) =>
                  setConfig((c) =>
                    c ? { ...c, requireModerationBeforePublic: e.target.checked } : c
                  )
                }
              />
              <span>Require Admin Approval Before Applying to Public Releases</span>
            </label>
          </div>

          {canMutate && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingConfig ? "Saving..." : "Save Engine Policy"}</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* 6. MODERATION QUEUE */}
      {subTab === "moderation" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
          {overview.moderationQueue.length === 0 ? (
            <p className="text-xs text-theme-muted">No generated artwork concepts to review yet.</p>
          ) : (
            overview.moderationQueue.map((item) => (
              <div
                key={item.projectId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-theme-main bg-theme-main p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.latestRevision && (
                    <AdminRevisionThumbnail
                      fileUrl={item.latestRevision.fileUrl}
                      alt={item.projectTitle}
                    />
                  )}
                  <div className="min-w-0 text-xs">
                    <p className="font-bold text-theme-main truncate">
                      {item.projectTitle} · {item.artistName}
                    </p>
                    <p className="text-[11px] text-theme-muted">
                      {item.directionName} · v{item.latestRevision?.versionNumber} · Status:{" "}
                      {item.latestRevision?.moderationStatus}
                    </p>
                  </div>
                </div>
                {canMutate && item.latestRevision && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handleModerate(item.projectId, item.latestRevision!.id, "approved")
                      }
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300 cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleModerate(
                          item.projectId,
                          item.latestRevision!.id,
                          "flagged",
                          "Flagged for brief or content policy review."
                        )
                      }
                      className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-300 cursor-pointer"
                    >
                      Flag
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 7. USAGE & FAILURE LOGS */}
      {subTab === "logs" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2">
          {overview.recentUsageLogs.length === 0 ? (
            <p className="text-xs text-theme-muted">No artwork studio telemetry recorded yet.</p>
          ) : (
            overview.recentUsageLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs tabular-nums"
              >
                <div>
                  <span className="font-mono font-bold uppercase text-theme-accent">{log.kind}</span>{" "}
                  <span className="text-theme-muted">
                    ws:{log.workspaceId.slice(0, 10)} · {log.model || "export"}
                  </span>
                  {log.errorMessage && (
                    <span className="text-rose-400 ml-2">
                      ({log.errorCode}: {log.errorMessage})
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-theme-muted">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}
      {/* LARGE SAMPLE COVER INSPECTOR MODAL */}
      {inspectedDirectionId && (() => {
        const coverDirections = overview.coverDirections || [];
        const identityDirections = overview.directions || [];
        const isCoverDirection = coverDirections.some((d) => d.id === inspectedDirectionId);
        const directions = isCoverDirection ? coverDirections : identityDirections;
        const currentIndex = directions.findIndex((d) => d.id === inspectedDirectionId);
        const dir = currentIndex >= 0 ? directions[currentIndex] : null;
        if (!dir) return null;

        const prevDir = directions[(currentIndex - 1 + directions.length) % directions.length];
        const nextDir = directions[(currentIndex + 1) % directions.length];
        const effectiveTitle = sampleReleaseTitle.trim() || "SAMPLE";
        const effectiveArtist = sampleArtistName.trim() || "Keedohub";

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`${dir.name} sample cover inspector`}
            onClick={() => setInspectedDirectionId(null)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-theme-main pb-3">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-accent font-bold">
                    {isCoverDirection ? "Release Cover" : "Visual Identity"} {String(currentIndex + 1).padStart(2, "0")} of {directions.length} · {dir.familyLabel}
                  </p>
                  <h3 className="text-base sm:text-lg font-bold text-theme-main">{dir.name}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setInspectedDirectionId(prevDir.id)}
                    className="rounded-lg border border-theme-main bg-theme-main p-1.5 text-theme-muted hover:text-theme-main cursor-pointer"
                    title="Previous visual direction"
                    aria-label="Previous visual direction"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedDirectionId(nextDir.id)}
                    className="rounded-lg border border-theme-main bg-theme-main p-1.5 text-theme-muted hover:text-theme-main cursor-pointer"
                    title="Next visual direction"
                    aria-label="Next visual direction"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedDirectionId(null)}
                    className="rounded-lg border border-theme-main bg-theme-main p-1.5 text-theme-muted hover:text-theme-main cursor-pointer"
                    aria-label="Close sample inspector"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-6 space-y-2.5">
                  <div className="rounded-xl overflow-hidden border border-theme-main shadow-lg">
                    <DirectionSampleCover
                      directionId={dir.id}
                      swatches={dir.swatchHexes}
                      directionName={dir.name}
                      releaseTitle={effectiveTitle}
                      artistName={effectiveArtist}
                      typographyPairing={dir.typographyPairing}
                      showTypography={sampleShowTypography}
                      sampleMode={isCoverDirection ? "cover_art" : "visual_identity"}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-theme-muted">
                      1:1 Sample · &ldquo;{effectiveTitle}&rdquo; — {effectiveArtist}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSampleShowTypography((v) => !v)}
                      className="rounded-md border border-theme-main bg-theme-main px-2.5 py-1 text-[11px] font-semibold text-theme-main cursor-pointer"
                    >
                      {sampleShowTypography ? "Hide Title Overlay" : "Show SAMPLE Overlay"}
                    </button>
                  </div>
                </div>

                <div className="md:col-span-6 space-y-3 text-xs">
                  <div className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-theme-accent font-bold">Tagline</span>
                    <p className="text-theme-main leading-relaxed">{dir.tagline}</p>
                  </div>
                  <div className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-theme-muted font-bold">Visual Language</span>
                    <p className="text-theme-muted leading-relaxed">{dir.visualLanguage}</p>
                  </div>
                  <div className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-theme-muted font-bold">Linework &amp; Shading</span>
                    <p className="text-theme-muted leading-relaxed">{dir.lineworkAndShading}</p>
                  </div>
                  <div className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-theme-muted font-bold">Color &amp; Texture</span>
                    <p className="text-theme-muted leading-relaxed">
                      {dir.colorStrategy}. Surface: {dir.textureNotes}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {dir.swatchHexes.map((hex, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 rounded-md border border-theme-main bg-theme-main px-2 py-1 text-[10px] font-mono text-theme-main"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-white/25"
                            style={{ backgroundColor: hex }}
                          />
                          {hex}
                        </span>
                      ))}
                    </div>
                    {!isCoverDirection && (
                      <button
                        type="button"
                        onClick={() => {
                          selectDirectionForEdit(dir);
                          setDirectionScope("identity");
                          setSubTab("directions");
                          setInspectedDirectionId(null);
                        }}
                        className="rounded-lg bg-theme-accent px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Edit Direction Recipe
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

