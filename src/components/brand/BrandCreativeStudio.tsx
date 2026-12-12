import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookmarkCheck,
  Check,
  Download,
  Eye,
  FileText,
  Film,
  Fingerprint,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  RefreshCw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { MEMBERSHIP_UPDATED_EVENT } from "../../hooks/useMembership";
import { api } from "../../services/api";
import {
  BrandCreativeCatalogItemView,
  BrandCreativeCollection,
  BrandCreativeFormatId,
  BrandCreativeFormatMeta,
  BrandCreativePaletteVariantId,
  BrandCreativeProject,
  BrandCreativeQuotaSummary,
  BrandCreativeTreatmentId,
  BrandCreativeTreatmentMeta,
  BrandRoomIllustrationId,
  BrandRoomLayoutId,
  BrandRoomMotionPresetId,
  MemberBrandCreativeDesignState,
} from "../../types";
import {
  downloadArtboardJpeg,
  downloadArtboardPdf,
  downloadArtboardPng,
  downloadArtboardSvg,
  downloadMultiFormatBatch,
  isSafeArtboardImageUrl,
  NeutralArtboard,
  renderArtboardToPngDataUrl,
} from "../../utils/creativeArtboardEngine";
import { getProjectSupportedFormats } from "../../utils/brandCreativeProject";
import { buildMemberArtboardConfig } from "./memberBrandRenderer";
import { BrandMotionPreview, downloadMemberMotionHtml } from "./BrandMotionPreview";
import { WorkspaceModuleSkeleton } from "../skeletons/ModuleSkeletons";

interface BrandCreativeStudioProps {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (section: string) => void;
  onRequest: (reqType: string, title: string, metadata?: Record<string, any>) => void;
}

const LAYOUT_LABELS: Array<{ id: BrandRoomLayoutId; label: string }> = [
  { id: "split_showcase", label: "Split Showcase" },
  { id: "swiss_editorial", label: "Swiss Grid" },
  { id: "illustrated_story", label: "Visual Story" },
  { id: "product_release_grid", label: "Modular Grid" },
  { id: "monolith_quote", label: "Centered Frame" },
  { id: "brutalist_typo", label: "Display Poster" },
  { id: "diagram_explainer", label: "Framework Card" },
  { id: "manifesto_column", label: "Editorial Column" },
  { id: "kinetic_poster", label: "Dynamic Angle" },
  { id: "cinematic_banner", label: "Letterbox Hero" },
  { id: "collage_poster", label: "Collage Mount" },
  { id: "spotlight_metric", label: "Crest Spotlight" },
];

const ILLUSTRATION_LABELS: Array<{ id: BrandRoomIllustrationId; label: string }> = [
  { id: "brand_identity_architecture", label: "Brand Architecture Specimen" },
  { id: "abstract_editorial_sculpture", label: "Architectural Geometric Plane" },
  { id: "creative_ops_pipeline", label: "Process Pipeline Grid" },
  { id: "community_creative_circle", label: "Audience Constellation" },
  { id: "creative_brain_network", label: "Strategic Knowledge Graph" },
  { id: "membership_ecosystem", label: "Core Hub & Pillars" },
  { id: "african_creative_futures", label: "Architectural Skyline" },
  { id: "release_rollout_stages", label: "Momentum Terraces" },
  { id: "artist_studio_session", label: "Studio Acoustics" },
  { id: "audio_mastering_waveform", label: "Calibration Spectrum" },
];

export const BrandCreativeStudio: React.FC<BrandCreativeStudioProps> = ({
  onNotify,
  onNavigateSection,
  onRequest,
}) => {
  const { activeWorkspace } = useAuth();
  const w = useWorkspace();
  const wsId = (w.workspace || activeWorkspace)?.id || "";
  const plan = w.brandPlan;

  const [loading, setLoading] = useState(true);
  const [collections, setCollections] = useState<BrandCreativeCollection[]>([]);
  const [templates, setTemplates] = useState<BrandCreativeCatalogItemView[]>([]);
  const [formats, setFormats] = useState<BrandCreativeFormatMeta[]>([]);
  const [treatments, setTreatments] = useState<BrandCreativeTreatmentMeta[]>([]);
  const [paletteMeta, setPaletteMeta] = useState<
    Array<{ id: string; label: string; description: string }>
  >([]);
  const [objectives, setObjectives] = useState<Array<{ id: string; label: string }>>([]);
  const [contentTypes, setContentTypes] = useState<Array<{ id: string; label: string }>>([]);
  const [motionPresets, setMotionPresets] = useState<
    Array<{ id: BrandRoomMotionPresetId; label: string }>
  >([]);
  const [projects, setProjects] = useState<BrandCreativeProject[]>([]);
  const [quota, setQuota] = useState<BrandCreativeQuotaSummary | null>(null);

  // Catalog Filters
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("all");
  const [selectedObjective, setSelectedObjective] = useState<string>("all");
  const [selectedContentType, setSelectedContentType] = useState<string>("all");
  const [industryFilter, setIndustryFilter] = useState("matched");
  const [selectedFormat, setSelectedFormat] = useState("all");
  const [onlyMotion, setOnlyMotion] = useState(false);
  const [onlyFeatured, setOnlyFeatured] = useState(false);
  const [industries, setIndustries] = useState<Array<{ id: string; label: string }>>([]);
  const [searchQuery, setSearchQuery] = useState("");

  // Active Workbench State
  const [mode, setMode] = useState<"catalog" | "studio">("catalog");
  const [selectedTemplate, setSelectedTemplate] = useState<BrandCreativeCatalogItemView | null>(
    null
  );
  const [activeProject, setActiveProject] = useState<BrandCreativeProject | null>(null);
  const [projectTitle, setProjectTitle] = useState("");
  const [activeFormatId, setActiveFormatId] = useState<BrandCreativeFormatId>("sq_1_1");
  const [linkedProductId, setLinkedProductId] = useState<string>("");
  const [linkedMomentId, setLinkedMomentId] = useState<string>("");
  const [design, setDesign] = useState<MemberBrandCreativeDesignState | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"copy" | "style">("copy");
  const [showGuides, setShowGuides] = useState(false);

  // Action busy flags
  const [aiFocus, setAiFocus] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSourceNote, setAiSourceNote] = useState<string | null>(null);
  const [savingProject, setSavingProject] = useState(false);
  const [savingToWork, setSavingToWork] = useState(false);
  const [exportingType, setExportingType] = useState<string | null>(null);
  const [proGateModal, setProGateModal] = useState<{
    mode: "direction" | "batch";
    template?: BrandCreativeCatalogItemView;
  } | null>(null);

  const loadCatalog = async () => {
    if (!wsId) return;
    setLoading(true);
    try {
      const res = await api.brandCreative.getCatalog(wsId);
      setCollections(res.collections || []);
      setTemplates(res.templates || []);
      setFormats(res.metadata?.formats || []);
      setTreatments(res.metadata?.treatments || []);
      setPaletteMeta(res.metadata?.paletteVariants || []);
      setObjectives(res.metadata?.objectives || []);
      setContentTypes(res.metadata?.contentTypes || []);
      setIndustries(res.metadata?.industries || []);
      setMotionPresets(res.metadata?.motionPresets || []);
      setProjects(res.projects || []);
      setQuota(res.quota || null);
    } catch (err: any) {
      onNotify(err?.message || "Unable to load Brand Creative Catalog", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, [wsId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleMembershipChanged = () => {
      void loadCatalog();
    };
    window.addEventListener(MEMBERSHIP_UPDATED_EVENT, handleMembershipChanged);
    return () => window.removeEventListener(MEMBERSHIP_UPDATED_EVENT, handleMembershipChanged);
  }, [wsId]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const wsInd = plan?.brandProfile?.industry;
    return templates.filter((t) => {
      if (selectedCollectionId !== "all" && t.collectionId !== selectedCollectionId) return false;
      if (selectedObjective !== "all" && t.objective !== selectedObjective) return false;
      if (selectedContentType !== "all" && t.contentType !== selectedContentType) return false;
      if (onlyMotion && !t.motionPresetId) return false;
      if (onlyFeatured && !t.featured) return false;
      const industry = industryFilter === "matched" ? wsInd : industryFilter;
      if (industry && industry !== "all" && !t.recommendedIndustries.includes(industry) && !t.recommendedIndustries.includes("general_business")) return false;
      if (selectedFormat !== "all" && !t.supportedFormats.includes(selectedFormat as BrandCreativeFormatId)) return false;
      if (q) {
        const hay = `${t.name} ${t.summary} ${t.collectionName || ""} ${t.compositionFamilyName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    templates,
    selectedCollectionId,
    selectedObjective,
    selectedContentType,
    onlyMotion,
    onlyFeatured,
    industryFilter,
    selectedFormat,
    searchQuery,
    plan?.brandProfile?.industry,
  ]);

  const openDirectionInStudio = (tpl: BrandCreativeCatalogItemView) => {
    if (tpl.lockedByPlan) {
      setProGateModal({ mode: "direction", template: tpl });
      return;
    }
    setSelectedTemplate(tpl);
    setActiveProject(null);
    setProjectTitle(`${plan?.brandProfile?.brandName || "Brand"} — ${tpl.name}`);
    setActiveFormatId(tpl.defaultFormatId || "sq_1_1");
    setDesign({ ...tpl.hydratedPreviewDesign });
    setLinkedProductId(plan?.products?.[0]?.id || "");
    setLinkedMomentId("");
    setAiSourceNote(null);
    setMode("studio");
  };

  const openSavedProjectInStudio = (proj: BrandCreativeProject) => {
    const tpl = templates.find((t) => t.id === proj.templateId) || null;
    setSelectedTemplate(tpl);
    setActiveProject(proj);
    setProjectTitle(proj.title);
    setActiveFormatId(proj.activeFormatId);
    setLinkedProductId(proj.linkedProductId || "");
    setLinkedMomentId(proj.linkedMomentId || "");
    setDesign({ ...proj.design });
    setAiSourceNote(null);
    setMode("studio");
  };

  const activeFormatMeta = useMemo(() => {
    return (
      formats.find((f) => f.id === activeFormatId) ||
      formats[0] || {
        id: "sq_1_1" as BrandCreativeFormatId,
        label: "Square Social Post (1:1)",
        shortLabel: "1:1 Square",
        aspectRatio: "1:1",
        width: 1080,
        height: 1080,
        channelHint: "Social Feed",
      }
    );
  }, [formats, activeFormatId]);

  const linkedProduct = useMemo(
    () => (w.products || []).find((p) => p.id === linkedProductId) || null,
    [w.products, linkedProductId]
  );

  const linkedMoment = useMemo(
    () => (plan?.moments || []).find((m) => m.id === linkedMomentId) || null,
    [plan?.moments, linkedMomentId]
  );

  const activePackCollection = useMemo(() => {
    const colId = selectedTemplate?.collectionId || activeProject?.collectionId;
    if (!colId) return null;
    const col = collections.find((c) => c.id === colId && c.isPack);
    if (!col) return null;
    const siblings = templates.filter((t) => t.collectionId === col.id);
    return siblings.length > 1 ? { collection: col, siblings } : null;
  }, [collections, templates, selectedTemplate?.collectionId, activeProject?.collectionId]);

  const renderedConfig = useMemo(() => {
    if (!design) return null;
    return buildMemberArtboardConfig({
      design,
      format: activeFormatMeta,
      plan,
      linkedProduct,
      linkedMoment,
    });
  }, [design, activeFormatMeta, plan, linkedProduct, linkedMoment]);

  const handleSyncBrandDnaCopy = () => {
    if (!design) return;
    const brandName = (plan?.brandProfile?.brandName || "Your Brand").trim();
    const tagline = (plan?.brandProfile?.tagline || `Crafted by ${brandName}`).trim();
    const audience = (plan?.brandProfile?.audience || "modern audiences").trim();
    const market = (plan?.brandProfile?.geographicMarket || "Global").trim();
    const positioning = (
      plan?.brandProfile?.positioning ||
      `Consistent brand storytelling built for ${audience}.`
    ).trim();

    if (selectedTemplate?.hydratedPreviewDesign && !linkedProduct && !linkedMoment) {
      setDesign({
        ...design,
        eyebrow: selectedTemplate.hydratedPreviewDesign.eyebrow,
        headline: selectedTemplate.hydratedPreviewDesign.headline,
        subheadline: selectedTemplate.hydratedPreviewDesign.subheadline,
        bodyCopy: selectedTemplate.hydratedPreviewDesign.bodyCopy,
        ctaLabel: selectedTemplate.hydratedPreviewDesign.ctaLabel,
      });
    } else {
      setDesign({
        ...design,
        eyebrow: `${brandName.toUpperCase()} · ${(linkedMoment?.title || plan?.brandProfile?.industryLabel || "CAMPAIGN").toUpperCase()}`.slice(0, 120),
        headline: (linkedProduct?.name || linkedMoment?.title || tagline || brandName).slice(0, 220),
        subheadline: (
          linkedProduct?.description ||
          `Crafted for ${audience} across ${market}.`
        ).slice(0, 320),
        bodyCopy: positioning.slice(0, 480),
      });
    }
    setAiSourceNote("Synced directly with Brand DNA tokens");
    onNotify("Synced copy to current Brand DNA & linked context.", "success");
  };

  const handleSaveProject = async (): Promise<BrandCreativeProject | null> => {
    if (!wsId || !design) return null;
    setSavingProject(true);
    try {
      if (activeProject) {
        const res = await api.brandCreative.updateProject(wsId, activeProject.id, {
          title: projectTitle.trim() || activeProject.title,
          activeFormatId,
          linkedProductId: linkedProductId || undefined,
          linkedMomentId: linkedMomentId || undefined,
          design,
        });
        setActiveProject(res.project);
        setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
        onNotify(`Updated draft "${res.project.title}" (v${res.project.version}).`, "success");
        return res.project;
      }

      if (!selectedTemplate) return null;
      const res = await api.brandCreative.createProject(wsId, {
        title: projectTitle.trim() || `${selectedTemplate.name} Draft`,
        templateId: selectedTemplate.id,
        activeFormatId,
        linkedProductId: linkedProductId || undefined,
        linkedMomentId: linkedMomentId || undefined,
        design,
      });
      setActiveProject(res.project);
      setProjects((prev) => [res.project, ...prev]);
      setQuota(res.quota);
      onNotify(`Saved new Brand Studio draft "${res.project.title}".`, "success");
      return res.project;
    } catch (err: any) {
      onNotify(err?.message || "Failed to save creative draft", "error");
      return null;
    } finally {
      setSavingProject(false);
    }
  };

  const handleDeleteProject = async (projId: string) => {
    if (!wsId) return;
    try {
      await api.brandCreative.deleteProject(wsId, projId);
      setProjects((prev) => prev.filter((p) => p.id !== projId));
      if (activeProject?.id === projId) {
        setActiveProject(null);
        setMode("catalog");
      }
      onNotify("Removed creative draft.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Could not delete project", "error");
    }
  };

  const handleUpdateProjectStatus = async (
    nextStatus: NonNullable<BrandCreativeProject["status"]>
  ) => {
    if (!wsId || !activeProject || !design) return;
    setSavingProject(true);
    try {
      const res = await api.brandCreative.updateProject(wsId, activeProject.id, {
        title: projectTitle.trim() || activeProject.title,
        activeFormatId,
        status: nextStatus,
        linkedProductId: linkedProductId || undefined,
        linkedMomentId: linkedMomentId || undefined,
        design,
      });
      setActiveProject(res.project);
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      onNotify(
        nextStatus === "published"
          ? "Published creative to your Public Brand Showcase gallery."
          : `Project status updated to ${nextStatus.replace("_", " ")}.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Failed to update project status", "error");
    } finally {
      setSavingProject(false);
    }
  };

  const handleAiAdaptCopy = async () => {
    if (!wsId || !design) return;
    setAiLoading(true);
    try {
      const res = await api.brandCreative.aiAdaptCopy(wsId, {
        templateId: selectedTemplate?.id,
        focus: aiFocus.trim() || undefined,
        linkedProductId: linkedProductId || undefined,
        linkedMomentId: linkedMomentId || undefined,
        currentHeadline: design.headline,
      });
      setDesign((prev) =>
        prev
          ? {
              ...prev,
              eyebrow: res.copy.eyebrow,
              headline: res.copy.headline,
              subheadline: res.copy.subheadline,
              bodyCopy: res.copy.bodyCopy,
              ctaLabel: res.copy.ctaLabel,
            }
          : prev
      );
      setQuota(res.quota);
      setAiSourceNote(
        res.source === "gemini-ai"
          ? "Adapted with Gemini + Brand DNA voice tokens"
          : "Adapted with structured Brand DNA rules engine"
      );
      onNotify("Copy adapted to your active Brand DNA.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to adapt copy", "error");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveToMyWork = async () => {
    if (!wsId || !renderedConfig || !design) return;
    setSavingToWork(true);
    try {
      let proj = activeProject;
      if (!proj) {
        proj = await handleSaveProject();
      } else {
        const res = await api.brandCreative.updateProject(wsId, proj.id, {
          title: projectTitle.trim() || proj.title,
          activeFormatId,
          linkedProductId: linkedProductId || undefined,
          linkedMomentId: linkedMomentId || undefined,
          design,
        });
        proj = res.project;
        setActiveProject(proj);
      }
      if (!proj) return;

      const dataUrl = await renderArtboardToPngDataUrl(
        renderedConfig.spec,
        renderedConfig.format,
        renderedConfig.palette,
        renderedConfig.identity,
        1080
      );
      const saved = await api.brandCreative.saveToLibrary(wsId, proj.id, {
        name: `${projectTitle.trim() || proj.title} (${activeFormatMeta.shortLabel})`,
        imageDataUrl: dataUrl,
        formatId: activeFormatMeta.id,
      });
      setActiveProject(saved.project);
      setProjects((prev) => prev.map((p) => (p.id === saved.project.id ? saved.project : p)));
      setQuota(saved.quota);
      await w.fetchWorkspaceData?.();
      onNotify("Saved rendered asset directly into My Work -> Library.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save asset to My Work", "error");
    } finally {
      setSavingToWork(false);
    }
  };

  const handleExport = async (type: "png" | "jpeg" | "svg" | "pdf" | "batch_pack" | "html_motion") => {
    if (!wsId || !renderedConfig || !design) return;
    setExportingType(type);
    try {
      const title = projectTitle.trim() || design.headline || "brand-creative";
      if (type === "batch_pack") {
        if (!quota?.canBatchExport) {
          setProGateModal({ mode: "batch", template: selectedTemplate || undefined });
          return;
        }
        const batchFormats = getProjectSupportedFormats(activeProject, selectedTemplate, activeFormatMeta.id)
          .map((fid) => formats.find((f) => f.id === fid))
          .filter((f): f is BrandCreativeFormatMeta => Boolean(f));
        const res = await api.brandCreative.recordExport(wsId, {
          projectId: activeProject?.id,
          templateId: selectedTemplate?.id || activeProject?.templateId,
          formatId: activeFormatMeta.id,
          exportType: "batch_pack",
          count: Math.max(1, batchFormats.length),
        });
        setQuota(res.quota);
        if (res.project) setActiveProject(res.project);
        await downloadMultiFormatBatch({
          spec: renderedConfig.spec,
          formats: batchFormats,
          palette: renderedConfig.palette,
          title,
          identity: renderedConfig.identity,
          exportType: "png",
        });
        onNotify(`Exported ${batchFormats.length}-format Brand pack (PNG).`, "success");
        return;
      }

      const res = await api.brandCreative.recordExport(wsId, {
        projectId: activeProject?.id,
        templateId: selectedTemplate?.id || activeProject?.templateId,
        formatId: activeFormatMeta.id,
        exportType: type,
        count: 1,
      });
      setQuota(res.quota);
      if (res.project) setActiveProject(res.project);

      if (type === "png") {
        await downloadArtboardPng(
          renderedConfig.spec,
          renderedConfig.format,
          renderedConfig.palette,
          title,
          renderedConfig.identity
        );
      } else if (type === "jpeg") {
        await downloadArtboardJpeg(
          renderedConfig.spec,
          renderedConfig.format,
          renderedConfig.palette,
          title,
          renderedConfig.identity
        );
      } else if (type === "svg") {
        downloadArtboardSvg(
          renderedConfig.spec,
          renderedConfig.format,
          renderedConfig.palette,
          title,
          renderedConfig.identity
        );
      } else if (type === "pdf") {
        await downloadArtboardPdf(
          renderedConfig.spec,
          renderedConfig.format,
          renderedConfig.palette,
          title,
          renderedConfig.identity
        );
      } else if (type === "html_motion") {
        downloadMemberMotionHtml({
          title,
          spec: renderedConfig.spec,
          format: renderedConfig.format,
          palette: renderedConfig.palette,
          identity: renderedConfig.identity,
          presetId: design.motionPresetId || "kinetic_typography",
        });
      }
      onNotify(`Exported ${type.toUpperCase()} (${activeFormatMeta.shortLabel}).`, "success");
    } catch (err: any) {
      onNotify(err?.message || `Export (${type}) failed`, "error");
    } finally {
      setExportingType(null);
    }
  };

  const handleEscalateToBespoke = () => {
    const headline = design?.headline || selectedTemplate?.name || "Brand Campaign Direction";
    const summary = [
      `Requested bespoke managed production evolved from self-serve Brand Creative Studio.`,
      selectedTemplate ? `Base Direction: ${selectedTemplate.name} (${selectedTemplate.compositionFamilyId})` : "",
      `Format: ${activeFormatMeta.label} (${activeFormatMeta.width}×${activeFormatMeta.height})`,
      design?.headline ? `Headline: "${design.headline}"` : "",
      design?.subheadline ? `Subheadline: "${design.subheadline}"` : "",
      linkedProduct ? `Linked Product/Offer: ${linkedProduct.name}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    onRequest("brand-campaign", `Bespoke Studio: ${headline.slice(0, 64)}`, {
      source: "brand_creative_studio_escalation",
      templateId: selectedTemplate?.id || activeProject?.templateId,
      compositionFamilyId:
        selectedTemplate?.compositionFamilyId || activeProject?.compositionFamilyId,
      formatId: activeFormatMeta.id,
      linkedProductId: linkedProductId || undefined,
      linkedMomentId: linkedMomentId || undefined,
      briefOverride: summary,
    });
  };

  if (loading) {
    return <WorkspaceModuleSkeleton cards={6} />;
  }

  const isGenerationExhausted =
    Boolean(quota) && quota!.generationsUsed >= quota!.generationsLimit;
  const isExportExhausted =
    Boolean(quota) && quota!.exportsUsed >= quota!.exportsLimit;

  const tokens = plan?.designTokens;

  return (
    <div className="space-y-4">
      {/* BRAND IDENTITY & QUOTA RIBBON (Strictly tabular & border-governed, zero pill clutter) */}
      <div className="bento-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)]">
              <span className="font-bold text-[var(--accent-pill-text)]">BRAND CREATIVE STUDIO</span>
              <span>/</span>
              <span>{plan?.brandProfile?.industryLabel || "Creative Business"}</span>
              <span>/</span>
              <span className="font-bold text-[var(--bento-text)]">
                {quota?.tier === "pro" ? "BRAND PRO" : "STARTER PLAN"}
              </span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
              {tokens?.brandName || "Your Brand"} — Adaptive Visual Department
            </h2>
            <p className="text-xs text-[var(--bento-muted)] max-w-2xl">
              Generate brand-consistent campaign visuals, launch banners, stories, and print-ready flyers powered directly by your Brand DNA and composition standards.
            </p>
          </div>

          {/* Brand DNA Tokens + Live Quota Meters */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 shrink-0">
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)]">
                Brand Swatches
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                {[tokens?.primaryColor, tokens?.secondaryColor, tokens?.accentColor].map(
                  (hex, i) => (
                    <span
                      key={i}
                      title={hex || "Token"}
                      className="h-4 w-4 rounded border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: hex || "#18181B" }}
                    />
                  )
                )}
                <button
                  type="button"
                  onClick={() => onNavigateSection?.("brand-profile")}
                  className="ml-1 text-[11px] font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                >
                  Edit DNA
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)]">
                Generations (30d)
              </div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[var(--bento-text)]">
                {quota?.generationsUsed ?? 0}{" "}
                <span className="text-xs font-normal text-[var(--bento-muted)]">
                  / {quota?.generationsLimit ?? 20}
                </span>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)]">
                Exports (30d)
              </div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[var(--bento-text)]">
                {quota?.exportsUsed ?? 0}{" "}
                <span className="text-xs font-normal text-[var(--bento-muted)]">
                  / {quota?.exportsLimit ?? 20}
                </span>
              </div>
            </div>
          </div>
        </div>

        {(isGenerationExhausted || isExportExhausted) && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--bento-text)]">
            <span>
              Monthly Studio {isGenerationExhausted ? "generation" : "export"} allowance reached on{" "}
              <strong className="font-mono">{quota?.planCode}</strong>. Existing saved drafts remain editable.
            </span>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("membership")}
                className="rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer shrink-0"
              >
                Upgrade Plan
              </button>
            )}
          </div>
        )}

        {/* Saved Drafts Strip */}
        {projects.length > 0 && (
          <div className="border-t border-[var(--bento-border)] pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                Workspace Saved Drafts ({projects.length})
              </span>
              {mode === "studio" && (
                <button
                  type="button"
                  onClick={() => setMode("catalog")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Catalog
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {projects.slice(0, 8).map((p) => {
                const isSelected = activeProject?.id === p.id && mode === "studio";
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs shrink-0 ${
                      isSelected
                        ? "border-[var(--accent-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openSavedProjectInStudio(p)}
                      className="text-left font-medium text-[var(--bento-text)] hover:underline cursor-pointer max-w-[180px] truncate"
                    >
                      {p.title}
                    </button>
                    <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                      v{p.version}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteProject(p.id)}
                      title="Delete draft"
                      className="text-[var(--bento-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* MODE 1: CURATED DIRECTION CATALOG */}
      {mode === "catalog" && (
        <div className="space-y-4">
          {collections.some((c) => c.isPack) && (
            <section className="bento-card rounded-2xl p-4" aria-label="Coordinated creative packs">
              <h2 className="text-sm font-bold text-[var(--bento-text)]">Coordinated creative packs</h2>
              <p className="mt-1 text-xs text-[var(--bento-muted)]">Explore related directions, then personalize and save each asset separately in your studio.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {collections.filter((c) => c.isPack).map((c) => (
                  <button key={c.id} type="button" onClick={() => { setSelectedCollectionId(c.id); setIndustryFilter("all"); setSelectedObjective("all"); setSelectedContentType("all"); setSelectedFormat("all"); setSearchQuery(""); }} className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-left text-xs text-[var(--bento-text)] hover:border-[var(--accent-border)]">
                    <span className="block font-semibold">{c.name}</span>
                    <span className="text-[var(--bento-muted)]">{templates.filter((t) => t.collectionId === c.id).length} related directions</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {/* Collection Filter Strip + Controls */}
          <div className="bento-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId("all")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    selectedCollectionId === "all"
                      ? "bg-theme-accent border-transparent"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  All Drops ({templates.length})
                </button>
                {collections.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCollectionId(c.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      selectedCollectionId === c.id
                        ? "bg-theme-accent border-transparent"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyFeatured((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    onlyFeatured
                      ? "border-[var(--accent-border)] bg-[var(--bento-elevated)] text-[var(--accent-pill-text)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  Featured
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyMotion((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    onlyMotion
                      ? "border-[var(--accent-border)] bg-[var(--bento-elevated)] text-[var(--accent-pill-text)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  <Film className="w-3 h-3" />
                  <span>Motion Ready</span>
                </button>
                <select aria-label="Filter by industry" value={industryFilter} onChange={(e) => setIndustryFilter(e.target.value)} className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs text-[var(--bento-text)]">
                  <option value="matched">My industry: {plan?.brandProfile?.industryLabel || "All"}</option>
                  <option value="all">All industries</option>
                  {industries.map((industry) => <option key={industry.id} value={industry.id}>{industry.label}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--bento-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search creative directions..."
                  className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] pl-8 pr-3 py-1.5 text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-muted)]"
                />
              </div>

              <select
                value={selectedObjective}
                onChange={(e) => setSelectedObjective(e.target.value)}
                aria-label="Filter by communication objective"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
              >
                <option value="all">All Objectives</option>
                {objectives.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>

              <select
                value={selectedContentType}
                onChange={(e) => setSelectedContentType(e.target.value)}
                aria-label="Filter by deliverable type"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
              >
                <option value="all">All Deliverable Types</option>
                {contentTypes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select aria-label="Filter by format" value={selectedFormat} onChange={(e) => setSelectedFormat(e.target.value)} className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs text-[var(--bento-text)]">
                <option value="all">All formats</option>
                {formats.map((format) => <option key={format.id} value={format.id}>{format.label}</option>)}
              </select>
            </div>
          </div>

          {/* Direction Grid */}
          {filteredTemplates.length === 0 ? (
            <div className="bento-card rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[var(--bento-text)]">
                No creative directions match this filter combination.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCollectionId("all");
                  setSelectedObjective("all");
                  setSelectedContentType("all");
                  setOnlyMotion(false);
                  setOnlyFeatured(false);
                  setIndustryFilter("all");
                  setSelectedFormat("all");
                  setSearchQuery("");
                }}
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                Show All Published Directions
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-4">
              {filteredTemplates.map((tpl) => {
                const fmt =
                  formats.find((f) => f.id === tpl.defaultFormatId) || activeFormatMeta;
                const previewCfg = buildMemberArtboardConfig({
                  design: tpl.hydratedPreviewDesign,
                  format: fmt,
                  plan,
                });

                return (
                  <div
                    key={tpl.id}
                    className="bento-card rounded-2xl overflow-hidden flex flex-col justify-between border border-[var(--bento-border)]"
                  >
                    {/* Live Brand-DNA Hydrated Artwork Preview */}
                    <div className="relative bg-zinc-950/90 p-2 sm:p-3 flex items-center justify-center min-h-[140px] sm:min-h-[210px] border-b border-[var(--bento-border)]">
                      <div className="w-full max-w-[230px] shadow-md rounded overflow-hidden">
                        <NeutralArtboard
                          spec={previewCfg.spec}
                          format={previewCfg.format}
                          palette={previewCfg.palette}
                          identity={previewCfg.identity}
                        />
                      </div>
                      <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 bg-black/75 text-white px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-mono uppercase tracking-wider">
                        {fmt.aspectRatio}
                      </div>
                      <div
                        className={`absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider ${
                          tpl.tierAccess === "pro"
                            ? "bg-amber-500/90 text-zinc-950"
                            : "bg-zinc-900/85 text-zinc-200 border border-white/15"
                        }`}
                      >
                        {tpl.tierAccess === "pro" ? (
                          <span className="inline-flex items-center gap-1">
                            {tpl.lockedByPlan && <Lock className="w-2.5 h-2.5" />}
                            PRO
                          </span>
                        ) : (
                          "INCLUDED"
                        )}
                      </div>
                    </div>

                    <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2 sm:gap-3">
                      <div className="space-y-1 sm:space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5 text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)]">
                          <span className="truncate">{tpl.compositionFamilyName || tpl.compositionFamilyId}</span>
                          {tpl.motionPresetId && (
                            <span className="hidden sm:inline-flex items-center gap-1 text-[var(--accent-pill-text)] font-bold shrink-0">
                              <Film className="w-3 h-3" /> MOTION READY
                            </span>
                          )}
                        </div>
                        <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] line-clamp-1 sm:line-clamp-none">
                          {tpl.name}
                        </h3>
                        <p className="text-[11px] sm:text-xs leading-relaxed text-[var(--bento-muted)] line-clamp-2 sm:line-clamp-none">
                          {tpl.summary}
                        </p>
                        <div className="pt-0.5 text-[10px] sm:text-[11px] font-mono text-[var(--bento-subtle)] line-clamp-1">
                          {tpl.supportedFormats.length} formats · {tpl.industryMatchReason}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[var(--bento-border)]">
                        <button
                          type="button"
                          onClick={() => openDirectionInStudio(tpl)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                            tpl.lockedByPlan
                              ? "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                              : "bg-theme-accent shadow-xs"
                          }`}
                        >
                          {tpl.lockedByPlan ? (
                            <>
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>Pro Direction</span>
                            </>
                          ) : (
                            <>
                              <Wand2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="sm:hidden">Personalize</span>
                              <span className="hidden sm:inline">Personalize in Studio</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Direct Managed Production Bridge */}
          <div className="bento-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent-pill-text)] font-bold">
                MANAGED STUDIO PRODUCTION
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[var(--bento-text)]">
                Need a custom pitch deck, 3D product render, packaging system, or multi-shoot campaign?
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onRequest("brand-campaign", "Bespoke Brand Campaign Commission", {
                  source: "brand_creative_studio_catalog",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Commission Custom Work</span>
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: CONTROLLED STUDIO WORKBENCH */}
      {mode === "studio" && design && renderedConfig && (
        <div className="space-y-4">
          {/* Top Workbench Action Header */}
          <div className="bento-card rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMode("catalog")}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Catalog</span>
              </button>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                aria-label="Creative project title"
                className="flex-1 min-w-0 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeProject && (
                <select
                  aria-label="Project lifecycle status"
                  value={activeProject.status || "draft"}
                  disabled={savingProject}
                  onChange={(e) =>
                    handleUpdateProjectStatus(
                      e.target.value as NonNullable<BrandCreativeProject["status"]>
                    )
                  }
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                >
                  <option value="draft">Private Draft</option>
                  <option value="in_progress">In Progress</option>
                  <option value="ready">Ready in Vault</option>
                  <option value="published">Published to Showcase</option>
                  <option value="archived">Archived</option>
                </select>
              )}

              <button
                type="button"
                onClick={handleSaveProject}
                disabled={savingProject}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingProject ? "Saving..." : activeProject ? "Update Draft" : "Save Draft"}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveToMyWork}
                disabled={savingToWork}
                className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>{savingToWork ? "Rendering..." : "Save to My Work"}</span>
              </button>
            </div>
          </div>

          {/* Retired Source Direction Notice (Preserves Saved Member Work) */}
          {activeProject && !selectedTemplate && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                The original catalog direction for this project has been retired from new discovery. Your saved project remains fully editable, exportable, and publishable.
              </span>
            </div>
          )}

          {/* Coordinated Pack Sibling Switcher */}
          {activePackCollection && (
            <div className="bento-card rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-mono text-[var(--bento-muted)]">
                <span className="font-bold text-[var(--accent-pill-text)]">PACK:</span>{" "}
                <span className="text-[var(--bento-text)] font-semibold">{activePackCollection.collection.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {activePackCollection.siblings.map((sib) => {
                  const isCurrent = selectedTemplate?.id === sib.id;
                  return (
                    <button
                      key={sib.id}
                      type="button"
                      onClick={() => openDirectionInStudio(sib)}
                      disabled={isCurrent}
                      className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        isCurrent
                          ? "border-[var(--accent-border)] bg-[var(--bento-elevated)] text-[var(--accent-pill-text)]"
                          : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                      }`}
                    >
                      {sib.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main Workbench Grid: Artboard Stage + Personalization Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* ARTBOARD STAGE (7 cols on desktop) */}
            <div className="lg:col-span-7 bento-card rounded-2xl p-4 space-y-3">
              {/* Format Switcher Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--bento-border)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {formats.map((f) => {
                    const supportedFormats = activeProject?.templateCapabilities?.supportedFormats || selectedTemplate?.supportedFormats;
                    const isSupported = !supportedFormats || supportedFormats.includes(f.id);
                    const isActive = activeFormatMeta.id === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setActiveFormatId(f.id)}
                        title={f.channelHint}
                        className={`rounded-md border px-2 py-1 text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                          isActive
                            ? "bg-theme-accent border-transparent"
                            : isSupported
                            ? "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)]"
                            : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] opacity-65"
                        }`}
                      >
                        {f.shortLabel}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-mono cursor-pointer ${
                    showGuides
                      ? "border-sky-500/60 bg-sky-500/10 text-sky-400"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  Guides
                </button>
              </div>

              {/* Artboard Canvas Frame */}
              <div className="rounded-xl bg-zinc-950 p-3 sm:p-5 flex flex-col items-center justify-center min-h-[340px]">
                <div
                  className="w-full shadow-2xl rounded overflow-hidden"
                  style={{
                    maxWidth:
                      activeFormatMeta.aspectRatio === "9:16"
                        ? "290px"
                        : activeFormatMeta.aspectRatio === "4:5" ||
                          activeFormatMeta.aspectRatio === "A4"
                        ? "390px"
                        : activeFormatMeta.aspectRatio === "1:1"
                        ? "460px"
                        : "640px",
                  }}
                >
                  {design.motionEnabled ? (
                    <BrandMotionPreview
                      spec={renderedConfig.spec}
                      format={renderedConfig.format}
                      palette={renderedConfig.palette}
                      identity={renderedConfig.identity}
                      presetId={design.motionPresetId || "kinetic_typography"}
                      title={projectTitle || design.headline}
                      onExportPosterPng={() => handleExport("png")}
                      onExportHtmlMotion={() => handleExport("html_motion")}
                    />
                  ) : (
                    <NeutralArtboard
                      spec={renderedConfig.spec}
                      format={renderedConfig.format}
                      palette={renderedConfig.palette}
                      identity={renderedConfig.identity}
                      showGuides={showGuides}
                    />
                  )}
                </div>
              </div>

              {/* Spec & Direct Export Strip */}
              <div className="pt-2 border-t border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[11px] font-mono text-[var(--bento-muted)]">
                  {activeFormatMeta.width}×{activeFormatMeta.height}PX · {activeFormatMeta.channelHint}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(["png", "jpeg", "svg", "pdf"] as const).map((fmtType) => (
                    <button
                      key={fmtType}
                      type="button"
                      onClick={() => handleExport(fmtType)}
                      disabled={Boolean(exportingType)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      {exportingType === fmtType ? "..." : fmtType}
                    </button>
                  ))}

                  {design.motionEnabled && (
                    <button
                      type="button"
                      onClick={() => handleExport("html_motion")}
                      disabled={Boolean(exportingType)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50"
                    >
                      <Film className="w-3 h-3" />
                      HTML Motion
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleExport("batch_pack")}
                    disabled={Boolean(exportingType)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase cursor-pointer ${
                      quota?.canBatchExport
                        ? "border-[var(--accent-border)] bg-[var(--bento-elevated)] text-[var(--accent-pill-text)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                    }`}
                    title={
                      quota?.canBatchExport
                        ? "Export all supported formats for this direction"
                        : "Requires Brand Pro"
                    }
                  >
                    {!quota?.canBatchExport && <Lock className="w-3 h-3" />}
                    <span>Batch Pack</span>
                  </button>
                </div>
              </div>
            </div>

            {/* CONTROLLED PERSONALIZATION INSPECTOR (5 cols on desktop) */}
            <div className="lg:col-span-5 bento-card rounded-2xl p-4 space-y-4">
              {/* Inspector Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)]">
                <button
                  type="button"
                  onClick={() => setInspectorTab("copy")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                    inspectorTab === "copy"
                      ? "bg-theme-accent"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Copy &amp; Context</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("style")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                    inspectorTab === "style"
                      ? "bg-theme-accent"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Brand Look &amp; Format</span>
                </button>
              </div>

              {inspectorTab === "copy" && (
                <div className="space-y-3">
                  {/* Offer & Moment Grounding */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Link Product / Offer
                      </label>
                      <select
                        value={linkedProductId}
                        onChange={(e) => setLinkedProductId(e.target.value)}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      >
                        <option value="">Brand General</option>
                        {(w.products || []).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Link Business Moment
                      </label>
                      <select
                        value={linkedMomentId}
                        onChange={(e) => setLinkedMomentId(e.target.value)}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      >
                        <option value="">None</option>
                        {(plan?.moments || [])
                          .filter((m) => m.status !== "cancelled")
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* AI Brand DNA Copy Adaptation Box + Free Sync */}
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                        Adapt Copy to Brand DNA
                      </span>
                      <button
                        type="button"
                        onClick={handleSyncBrandDnaCopy}
                        className="text-[10px] font-mono font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] underline cursor-pointer"
                      >
                        Sync DNA Copy
                      </button>
                    </div>
                    {aiSourceNote && (
                      <div className="text-[10px] font-mono text-[var(--bento-muted)]">
                        {aiSourceNote}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={aiFocus}
                        onChange={(e) => setAiFocus(e.target.value)}
                        placeholder="Campaign focus (e.g. Q2 Weekend Tasting Drop)"
                        className="flex-1 min-w-0 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                      <button
                        type="button"
                        onClick={handleAiAdaptCopy}
                        disabled={aiLoading || isGenerationExhausted}
                        className="inline-flex items-center gap-1 rounded-lg bg-theme-accent px-3 py-1.5 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {aiLoading ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>Adapt</span>
                      </button>
                    </div>
                  </div>

                  {/* Structured Copy Fields */}
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Eyebrow Tag
                      </label>
                      <input
                        type="text"
                        value={design.eyebrow}
                        onChange={(e) =>
                          setDesign({ ...design, eyebrow: e.target.value })
                        }
                        maxLength={120}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Display Headline
                      </label>
                      <textarea
                        rows={2}
                        value={design.headline}
                        onChange={(e) =>
                          setDesign({ ...design, headline: e.target.value })
                        }
                        maxLength={220}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-text)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Subheadline
                      </label>
                      <input
                        type="text"
                        value={design.subheadline}
                        onChange={(e) =>
                          setDesign({ ...design, subheadline: e.target.value })
                        }
                        maxLength={320}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Supporting Copy
                      </label>
                      <textarea
                        rows={2}
                        value={design.bodyCopy}
                        onChange={(e) =>
                          setDesign({ ...design, bodyCopy: e.target.value })
                        }
                        maxLength={480}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                          CTA Button
                        </label>
                        <input
                          type="text"
                          value={design.ctaLabel}
                          onChange={(e) =>
                            setDesign({ ...design, ctaLabel: e.target.value })
                          }
                          maxLength={48}
                          className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                          Top Right Label
                        </label>
                        <input
                          type="text"
                          value={design.categoryLabel}
                          onChange={(e) =>
                            setDesign({ ...design, categoryLabel: e.target.value })
                          }
                          maxLength={48}
                          className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {inspectorTab === "style" && (
                <div className="space-y-3.5">
                  {/* Brand-Adaptive Color Variant Selector */}
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
                      Brand DNA Color Mood
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        Object.keys(renderedConfig.allPalettes) as BrandCreativePaletteVariantId[]
                      ).map((pid) => {
                        const pal = renderedConfig.allPalettes[pid];
                        const meta = paletteMeta.find((m) => m.id === pid);
                        const active = design.paletteVariant === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => setDesign({ ...design, paletteVariant: pid })}
                            className={`flex items-center gap-2 rounded-lg border p-2 text-left cursor-pointer ${
                              active
                                ? "border-[var(--accent-border)] bg-[var(--bento-elevated)]"
                                : "border-[var(--bento-border)] bg-[var(--bento-bg)]"
                            }`}
                          >
                            <span
                              className="h-6 w-6 rounded border border-white/15 shrink-0 flex items-center justify-center"
                              style={{ backgroundColor: pal.background }}
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: pal.accent }}
                              />
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--bento-text)] leading-tight truncate">
                              {meta?.label || pal.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Layout Archetype & Visual Scene */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Layout Architecture
                      </label>
                      <select
                        value={design.layoutId}
                        onChange={(e) =>
                          setDesign({ ...design, layoutId: e.target.value as BrandRoomLayoutId })
                        }
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      >
                        {LAYOUT_LABELS.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Visual Illustration Scene
                      </label>
                      <select
                        value={design.illustrationId}
                        onChange={(e) =>
                          setDesign({
                            ...design,
                            illustrationId: e.target.value as BrandRoomIllustrationId,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      >
                        {ILLUSTRATION_LABELS.map((ill) => (
                          <option key={ill.id} value={ill.id}>
                            {ill.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Composable Visual Treatments */}
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
                      Composable Visual Treatments
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {treatments.map((tr) => {
                        const active = (design.treatmentIds || []).includes(tr.id);
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => {
                              const current = design.treatmentIds || [];
                              const next = active
                                ? current.filter((x) => x !== tr.id)
                                : [...current.filter((x) => x !== "clean"), tr.id];
                              setDesign({
                                ...design,
                                treatmentIds:
                                  next.length > 0
                                    ? (next.slice(0, 3) as BrandCreativeTreatmentId[])
                                    : ["clean"],
                              });
                            }}
                            title={tr.description}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                              active
                                ? "border-[var(--accent-border)] bg-[var(--bento-elevated)] text-[var(--accent-pill-text)] font-bold"
                                : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                            <span>{tr.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Safe Brand Photo URL Slot */}
                  {(activeProject?.templateCapabilities?.supportsImageSlot ?? selectedTemplate?.supportsImageSlot ?? true) && (
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                        Optional Focal Image URL (HTTPS or Upload Path)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={design.imageUrl || ""}
                          onChange={(e) =>
                            setDesign({ ...design, imageUrl: e.target.value })
                          }
                          placeholder="https://... (leave empty for vector stage)"
                          className="flex-1 min-w-0 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                        />
                        {design.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setDesign({ ...design, imageUrl: "" })}
                            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 text-xs text-[var(--bento-muted)] cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      {design.imageUrl && !isSafeArtboardImageUrl(design.imageUrl) && (
                        <p className="mt-1 text-[11px] text-amber-400">
                          Only HTTPS URLs, /uploads/ paths, or valid raster image data URIs are rendered on the artboard.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Motion + Branding Toggles */}
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2.5">
                    <label className="flex items-center justify-between text-xs font-medium text-[var(--bento-text)] cursor-pointer">
                      <span>Show Brand Logo / Monogram</span>
                      <input
                        type="checkbox"
                        checked={design.showLogo}
                        onChange={(e) => setDesign({ ...design, showLogo: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between text-xs font-medium text-[var(--bento-text)] cursor-pointer">
                      <span>Show Footer Brand Tagline</span>
                      <input
                        type="checkbox"
                        checked={design.showFooterContact}
                        onChange={(e) =>
                          setDesign({ ...design, showFooterContact: e.target.checked })
                        }
                      />
                    </label>
                    <div className="pt-1 border-t border-[var(--bento-border)] space-y-2">
                      <label className="flex items-center justify-between text-xs font-medium text-[var(--bento-text)] cursor-pointer">
                        <span className="inline-flex items-center gap-1.5">
                          <Film className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                          Enable Motion Preview &amp; HTML5 Export
                        </span>
                        <input
                          type="checkbox"
                          checked={design.motionEnabled}
                          onChange={(e) =>
                            setDesign({
                              ...design,
                              motionEnabled: e.target.checked,
                              motionPresetId: design.motionPresetId || "kinetic_typography",
                            })
                          }
                        />
                      </label>
                      {design.motionEnabled && (
                        <select
                          value={design.motionPresetId || "kinetic_typography"}
                          onChange={(e) =>
                            setDesign({
                              ...design,
                              motionPresetId: e.target.value as BrandRoomMotionPresetId,
                            })
                          }
                          className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                        >
                          {(motionPresets.length > 0
                            ? motionPresets
                            : [
                                { id: "kinetic_typography", label: "Kinetic Typography" },
                                { id: "editorial_sweep", label: "Editorial Sweep" },
                                { id: "split_reveal", label: "Split Reveal" },
                                { id: "product_spotlight", label: "Product Spotlight" },
                                { id: "signal_pulse", label: "Signal Pulse" },
                                { id: "brutalist_stutter", label: "Brutalist Stutter" },
                              ]
                          ).map((mp) => (
                            <option key={mp.id} value={mp.id}>
                              {mp.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Escalate to Bespoke Managed Studio Production */}
              <div className="pt-3 border-t border-[var(--bento-border)] flex flex-col gap-2">
                <div className="text-[11px] text-[var(--bento-muted)]">
                  Want a senior producer to expand this direction into a bespoke multi-asset campaign?
                </div>
                <button
                  type="button"
                  onClick={handleEscalateToBespoke}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Request Bespoke Studio Production</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {proGateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Brand Pro Upgrade Options"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Brand Pro Entitlement</span>
                </div>
                <h3 className="mt-1 font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  {proGateModal.mode === "batch"
                    ? "Multi-Format Batch Export"
                    : proGateModal.template?.name || "Pro Creative Direction"}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close upgrade dialog"
                onClick={() => setProGateModal(null)}
                className="rounded-lg border border-[var(--bento-border)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
              {proGateModal.mode === "batch"
                ? "Exporting all aspect ratios in one synchronized Brand Pack zip is included on Brand Pro."
                : proGateModal.template?.summary ||
                  "Unlock Pro curated campaign directions, multi-format batch exports, and expanded monthly Studio allowances."}
            </p>

            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1.5 text-[11px] text-[var(--bento-text)]">
              <p className="font-semibold">Included with Brand Pro:</p>
              <ul className="space-y-1 text-[var(--bento-muted)]">
                <li>• Full access to Starter &amp; Pro Brand Creative directions</li>
                <li>• Multi-format PNG batch pack exports &amp; Brand DNA sync</li>
                <li>• Expanded monthly generation, export, and brief allowances</li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const targetTpl = proGateModal.template;
                  setProGateModal(null);
                  if (onNavigateSection) {
                    onNavigateSection("membership");
                  } else {
                    onNotify(
                      `Open Membership & Billing in your workspace to unlock ${targetTpl?.name || "Brand Pro"}.`,
                      "info"
                    );
                  }
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold cursor-pointer shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Upgrade to Brand Pro</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetTpl = proGateModal.template;
                  setProGateModal(null);
                  onRequest(
                    "brand-campaign",
                    targetTpl ? `Bespoke: ${targetTpl.name}` : "Bespoke Brand Campaign Commission",
                    {
                      source: "brand_creative_studio_pro_gate",
                      templateId: targetTpl?.id,
                      formatId: activeFormatId,
                    }
                  );
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Commission Studio</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
