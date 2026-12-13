import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Eye,
  FolderPlus,
  History,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Wand2,
} from "lucide-react";
import { api } from "../../services/api";
import {
  AdminAuditLogItem,
  BrandCreativeCollection,
  BrandCreativeContentType,
  BrandCreativeFormatId,
  BrandCreativeFormatMeta,
  BrandCreativeObjective,
  BrandCreativePaletteVariantId,
  BrandCreativeTemplate,
  BrandCreativeTemplateStatus,
  BrandCreativeTierAccess,
  BrandCreativeTreatmentId,
  BrandRoomIllustrationId,
  BrandRoomLayoutId,
  BrandRoomMotionPresetId,
  SystemAdminRole,
} from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import {
  deriveMemberBrandPalettes,
  NeutralArtboard,
} from "../../utils/creativeArtboardEngine";
import { AdminTableSkeleton } from "../skeletons/ModuleSkeletons";
import { ArtistArtworkAdminPanel } from "./ArtistArtworkAdminPanel";

const ILLUSTRATION_OPTIONS: Array<{ id: BrandRoomIllustrationId; label: string }> = [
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

interface CreativeCatalogTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

const SAMPLE_BRAND_PROFILES = [
  {
    id: "hospitality",
    label: "Hospitality: Zuri Bistro",
    brandName: "Zuri Bistro",
    tagline: "Wood-fired seasonal plates & late-night listening bar.",
    market: "Lagos & Accra",
    primaryColor: "#1E293B",
    secondaryColor: "#78350F",
    accentColor: "#D97706",
    eyebrow: "ZURI BISTRO · SEASONAL EDIT",
    headline: "Autumn Tasting Table Now Open.",
    subheadline: "Curated five-course hearth menu every Friday & Saturday.",
    ctaLabel: "Reserve Table",
  },
  {
    id: "saas",
    label: "Tech / SaaS: PayGrid Core",
    brandName: "PayGrid Core",
    tagline: "Treasury settlement rails for modern African commerce.",
    market: "Pan-African",
    primaryColor: "#0F172A",
    secondaryColor: "#1E1B4B",
    accentColor: "#10B981",
    eyebrow: "PAYGRID CORE · RELEASE 4.2",
    headline: "Instant Multi-Currency Treasury.",
    subheadline: "Reconcile payouts across 14 corridors with automated audit trails.",
    ctaLabel: "Book Demo",
  },
  {
    id: "fashion",
    label: "Fashion: Kora Atelier",
    brandName: "Kora Atelier",
    tagline: "Hand-loomed minimalist outerwear from West Africa.",
    market: "Lagos · London",
    primaryColor: "#18181B",
    secondaryColor: "#44403C",
    accentColor: "#DC2626",
    eyebrow: "KORA ATELIER · CAPSULE 08",
    headline: "Architectural Linen Editions.",
    subheadline: "Limited numbered run crafted from organic hand-dyed weaves.",
    ctaLabel: "Shop Edit",
  },
];

const STATUS_BADGES: Record<BrandCreativeTemplateStatus, string> = {
  draft: "border-zinc-600/50 bg-zinc-800 text-zinc-300",
  staging: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  published: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  retired: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  archived: "border-red-500/40 bg-red-500/15 text-red-300",
};

export const CreativeCatalogTab: React.FC<CreativeCatalogTabProps> = ({
  currentUserRole,
  onRefreshStats,
}) => {
  const canMutate = hasFullAdminAccess(currentUserRole);

  const [catalogScope, setCatalogScope] = useState<"brand" | "artist">("artist");
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<"templates" | "collections" | "audit">("templates");
  const [collections, setCollections] = useState<BrandCreativeCollection[]>([]);
  const [templates, setTemplates] = useState<BrandCreativeTemplate[]>([]);
  const [metadata, setMetadata] = useState<any>({});
  const [stats, setStats] = useState<any>({});
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([]);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Selected Direction Editor
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplForm, setTplForm] = useState({
    name: "",
    collectionId: "",
    summary: "",
    objective: "launch" as BrandCreativeObjective,
    contentType: "social_post" as BrandCreativeContentType,
    compositionFamilyId: "asymmetric_editorial",
    layoutId: "split_showcase" as BrandRoomLayoutId,
    defaultIllustrationId: "brand_identity_architecture" as BrandRoomIllustrationId,
    supportedFormats: ["sq_1_1", "portrait_4_5"] as BrandCreativeFormatId[],
    defaultFormatId: "sq_1_1" as BrandCreativeFormatId,
    supportedTreatments: ["clean", "editorial_grid", "paper_grain"] as BrandCreativeTreatmentId[],
    defaultTreatmentId: "clean" as BrandCreativeTreatmentId,
    defaultPaletteVariant: "brand_dark" as BrandCreativePaletteVariantId,
    recommendedIndustries: ["general_business"] as string[],
    motionPresetId: "" as string,
    supportsImageSlot: true,
    tierAccess: "free" as BrandCreativeTierAccess,
    featured: false,
    status: "draft" as BrandCreativeTemplateStatus,
    eyebrowTemplate: "{{BRAND_UPPER}} · CAMPAIGN",
    headlineTemplate: "{{PRODUCT_OR_TAGLINE}}",
    subheadlineTemplate: "Built for {{AUDIENCE}} across {{MARKET}}.",
    bodyTemplate: "{{POSITIONING}}",
    ctaLabel: "Explore Offer",
    categoryLabel: "CAMPAIGN",
    versionNote: "",
  });

  // Collection Form
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [colForm, setColForm] = useState({
    name: "",
    seasonLabel: "Seasonal Drop",
    description: "",
    status: "draft" as BrandCreativeTemplateStatus,
    featured: false,
    displayOrder: 5,
    recommendedIndustries: ["general_business"] as string[],
    isPack: false,
    releaseAt: "",
    retireAt: "",
  });

  // Staging Sample Preview Profile
  const [sampleProfileId, setSampleProfileId] = useState<string>("hospitality");
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [registryStatusFilter, setRegistryStatusFilter] = useState<string>("all");
  const [registryQuery, setRegistryQuery] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.adminBrandCatalog.getOverview();
      setCollections(res.collections || []);
      setTemplates(res.templates || []);
      setMetadata(res.metadata || {});
      setStats(res.stats || {});
      setAuditLogs(res.auditLogs || []);
      if (!editingTplId && res.templates?.length > 0) {
        selectTemplateForEdit(res.templates[0]);
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load catalog overview" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const selectTemplateForEdit = (tpl: BrandCreativeTemplate) => {
    setEditingTplId(tpl.id);
    setTplForm({
      name: tpl.name,
      collectionId: tpl.collectionId,
      summary: tpl.summary,
      objective: tpl.objective,
      contentType: tpl.contentType,
      compositionFamilyId: tpl.compositionFamilyId,
      layoutId: tpl.layoutId,
      defaultIllustrationId: tpl.defaultIllustrationId,
      supportedFormats: tpl.supportedFormats,
      defaultFormatId: tpl.defaultFormatId,
      supportedTreatments: tpl.supportedTreatments,
      defaultTreatmentId: tpl.defaultTreatmentId,
      defaultPaletteVariant: tpl.defaultPaletteVariant,
      recommendedIndustries: tpl.recommendedIndustries || ["general_business"],
      motionPresetId: tpl.motionPresetId || "",
      supportsImageSlot: tpl.supportsImageSlot,
      tierAccess: tpl.tierAccess,
      featured: tpl.featured,
      status: tpl.status,
      eyebrowTemplate: tpl.defaultCopy.eyebrowTemplate,
      headlineTemplate: tpl.defaultCopy.headlineTemplate,
      subheadlineTemplate: tpl.defaultCopy.subheadlineTemplate,
      bodyTemplate: tpl.defaultCopy.bodyTemplate,
      ctaLabel: tpl.defaultCopy.ctaLabel,
      categoryLabel: tpl.defaultCopy.categoryLabel,
      versionNote: "",
    });
  };

  const resetNewTemplate = () => {
    setEditingTplId(null);
    setTplForm({
      name: "",
      collectionId: collections[0]?.id || "bcc_launch_architecture",
      summary: "",
      objective: "launch",
      contentType: "social_post",
      compositionFamilyId: "asymmetric_editorial",
      layoutId: "split_showcase",
      defaultIllustrationId: "brand_identity_architecture",
      supportedFormats: ["sq_1_1", "portrait_4_5"],
      defaultFormatId: "sq_1_1",
      supportedTreatments: ["clean", "editorial_grid", "paper_grain"],
      defaultTreatmentId: "clean",
      defaultPaletteVariant: "brand_dark",
      recommendedIndustries: ["general_business"],
      motionPresetId: "",
      supportsImageSlot: true,
      tierAccess: "free",
      featured: false,
      status: "draft",
      eyebrowTemplate: "{{BRAND_UPPER}} · CAMPAIGN",
      headlineTemplate: "{{PRODUCT_OR_TAGLINE}}",
      subheadlineTemplate: "Built for {{AUDIENCE}} across {{MARKET}}.",
      bodyTemplate: "{{POSITIONING}}",
      ctaLabel: "Explore Offer",
      categoryLabel: "CAMPAIGN",
      versionNote: "Initial draft",
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setNotice(null);
    const payload: any = {
      name: tplForm.name,
      collectionId: tplForm.collectionId,
      summary: tplForm.summary,
      objective: tplForm.objective,
      contentType: tplForm.contentType,
      compositionFamilyId: tplForm.compositionFamilyId,
      layoutId: tplForm.layoutId,
      defaultIllustrationId: tplForm.defaultIllustrationId,
      supportedFormats: tplForm.supportedFormats,
      defaultFormatId: tplForm.defaultFormatId,
      supportedTreatments: tplForm.supportedTreatments,
      defaultTreatmentId: tplForm.defaultTreatmentId,
      defaultPaletteVariant: tplForm.defaultPaletteVariant,
      recommendedIndustries: tplForm.recommendedIndustries,
      motionPresetId: tplForm.motionPresetId || "",
      supportsImageSlot: tplForm.supportsImageSlot,
      tierAccess: tplForm.tierAccess,
      featured: tplForm.featured,
      status: tplForm.status,
      defaultCopy: {
        eyebrowTemplate: tplForm.eyebrowTemplate,
        headlineTemplate: tplForm.headlineTemplate,
        subheadlineTemplate: tplForm.subheadlineTemplate,
        bodyTemplate: tplForm.bodyTemplate,
        ctaLabel: tplForm.ctaLabel,
        categoryLabel: tplForm.categoryLabel,
      },
      versionNote: tplForm.versionNote || undefined,
    };

    try {
      if (editingTplId) {
        const res = await api.adminBrandCatalog.updateTemplate(editingTplId, payload);
        setNotice({ type: "success", text: `Updated direction "${res.template.name}" (v${res.template.version}).` });
      } else {
        const res = await api.adminBrandCatalog.createTemplate(payload);
        setEditingTplId(res.template.id);
        setNotice({ type: "success", text: `Created catalog direction "${res.template.name}".` });
      }
      await loadData();
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save direction" });
    }
  };

  const handleTransitionStatus = async (tplId: string, nextStatus: BrandCreativeTemplateStatus) => {
    if (!canMutate) return;
    try {
      const res = await api.adminBrandCatalog.transitionStatus(tplId, nextStatus);
      setNotice({ type: "success", text: `"${res.template.name}" moved to ${nextStatus.toUpperCase()}.` });
      await loadData();
      if (editingTplId === tplId) selectTemplateForEdit(res.template);
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Status transition failed" });
    }
  };

  const handleDeleteTemplate = async (tplId: string) => {
    if (!canMutate) return;
    try {
      const res = await api.adminBrandCatalog.deleteTemplate(tplId);
      if (editingTplId === tplId) resetNewTemplate();
      setNotice({
        type: "success",
        text: res?.retiredInsteadOfDeleted
          ? "Direction has existing member projects and was safely retired instead of deleted."
          : "Deleted catalog direction.",
      });
      await loadData();
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Delete failed" });
    }
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    try {
      const payload = { ...colForm, releaseAt: colForm.releaseAt ? `${colForm.releaseAt}Z` : "", retireAt: colForm.retireAt ? `${colForm.retireAt}Z` : "" };
      if (editingColId) {
        await api.adminBrandCatalog.updateCollection(editingColId, payload);
        setNotice({ type: "success", text: `Updated collection "${colForm.name}".` });
      } else {
        await api.adminBrandCatalog.createCollection(payload);
        setNotice({ type: "success", text: `Created collection "${colForm.name}".` });
      }
      setEditingColId(null);
      setColForm({
        name: "",
        seasonLabel: "Seasonal Drop",
        description: "",
        status: "draft",
        featured: false,
        displayOrder: 5,
        recommendedIndustries: ["general_business"],
        isPack: false,
        releaseAt: "",
        retireAt: "",
      });
      await loadData();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Collection save failed" });
    }
  };

  const activeSampleProfile = useMemo(
    () =>
      SAMPLE_BRAND_PROFILES.find((s) => s.id === sampleProfileId) ||
      SAMPLE_BRAND_PROFILES[0],
    [sampleProfileId]
  );

  const stagingPreviewConfig = useMemo(() => {
    const palettes = deriveMemberBrandPalettes({
      primaryColor: activeSampleProfile.primaryColor,
      secondaryColor: activeSampleProfile.secondaryColor,
      accentColor: activeSampleProfile.accentColor,
    });
    const formatsList: BrandCreativeFormatMeta[] = metadata?.formats || [];
    const format =
      formatsList.find((f) => f.id === tplForm.defaultFormatId) || {
        id: "sq_1_1",
        label: "Square (1:1)",
        shortLabel: "1:1",
        aspectRatio: "1:1",
        width: 1080,
        height: 1080,
        channelHint: "Social",
      };

    return {
      format,
      palette: palettes[tplForm.defaultPaletteVariant] || palettes.brand_dark,
      identity: {
        mode: "member_brand" as const,
        brandName: activeSampleProfile.brandName,
        tagline: activeSampleProfile.tagline,
        market: activeSampleProfile.market,
      },
      spec: {
        eyebrow: activeSampleProfile.eyebrow,
        headline: activeSampleProfile.headline,
        subheadline: activeSampleProfile.subheadline,
        bodyCopy: activeSampleProfile.tagline,
        ctaLabel: tplForm.ctaLabel || activeSampleProfile.ctaLabel,
        categoryLabel: tplForm.categoryLabel || "CAMPAIGN",
        layoutId: tplForm.layoutId,
        illustrationId: tplForm.defaultIllustrationId,
        treatmentIds: [tplForm.defaultTreatmentId],
        showLogo: true,
        showFooter: true,
        footerLeftText: `${activeSampleProfile.brandName.toUpperCase()} · ${activeSampleProfile.tagline}`,
        footerRightText: activeSampleProfile.market,
      },
    };
  }, [activeSampleProfile, tplForm, metadata]);

  const currentEditedTemplate = useMemo(
    () => templates.find((t) => t.id === editingTplId) || null,
    [templates, editingTplId]
  );

  const filteredAdminTemplates = useMemo(() => {
    const q = registryQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (registryStatusFilter !== "all" && t.status !== registryStatusFilter) return false;
      if (q && !`${t.name} ${t.layoutId} ${t.compositionFamilyId}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [templates, registryStatusFilter, registryQuery]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 border-b border-theme-main pb-3">
        <button
          type="button"
          onClick={() => setCatalogScope("brand")}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            catalogScope === "brand"
              ? "bg-theme-accent text-white border-transparent"
              : "border-theme-main bg-theme-card text-theme-muted hover:text-theme-main"
          }`}
        >
          Brand Creative Catalog
        </button>
        <button
          type="button"
          onClick={() => setCatalogScope("artist")}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            catalogScope === "artist"
              ? "bg-theme-accent text-white border-transparent"
              : "border-theme-main bg-theme-card text-theme-muted hover:text-theme-main"
          }`}
        >
          Artist Artwork Engine
        </button>
      </div>

      {catalogScope === "artist" ? (
        <ArtistArtworkAdminPanel currentUserRole={currentUserRole} onRefreshStats={onRefreshStats} />
      ) : loading ? (
        <AdminTableSkeleton rows={6} />
      ) : (
        <div className="space-y-5">
      {/* Header & Governance Scope Isolation Notice */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-theme-accent font-bold">
            <Layers className="w-3.5 h-3.5" />
            <span>MEMBER CREATIVE ECOSYSTEM GOVERNANCE</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-theme-main">
            Brand Creative Catalog, Collections &amp; Staging QA
          </h2>
          <p className="text-xs text-theme-muted max-w-2xl">
            Govern curated directions exposed to Brand Workspaces inside Creative Department. Strictly separated from KeedoHub&apos;s internal Brand Room marketing studio. Draft and Staging directions remain invisible to members until published.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Published Drops</div>
            <div className="font-mono text-base font-bold text-theme-main">
              {stats.publishedCollections ?? 0} / {stats.totalCollections ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Published Dir.</div>
            <div className="font-mono text-base font-bold text-emerald-400">
              {stats.publishedTemplates ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Staging / Draft</div>
            <div className="font-mono text-base font-bold text-amber-400">
              {stats.stagingOrDraftTemplates ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Pro Gated</div>
            <div className="font-mono text-base font-bold text-theme-main">
              {stats.proTemplates ?? 0}
            </div>
          </div>
        </div>
      </div>

      {!canMutate && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Support role has read-only access to Member Brand Creative Catalog governance.</span>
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

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "templates", label: `Directions (${templates.length})` },
            { id: "collections", label: `Collections / Drops (${collections.length})` },
            { id: "audit", label: `Catalog Audit Log (${auditLogs.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === tab.id
                ? "bg-theme-accent text-white border-transparent"
                : "border-theme-main bg-theme-card text-theme-muted hover:text-theme-main"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* DIRECTIONS TAB */}
      {subTab === "templates" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Direction List (5 cols) */}
          <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                Creative Directions Registry
              </h3>
              {canMutate && (
                <button
                  type="button"
                  onClick={resetNewTemplate}
                  className="inline-flex items-center gap-1 rounded-lg bg-theme-accent px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Direction
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={registryQuery}
                onChange={(e) => setRegistryQuery(e.target.value)}
                placeholder="Search directions..."
                aria-label="Search creative directions"
                className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
              />
              <select
                value={registryStatusFilter}
                onChange={(e) => setRegistryStatusFilter(e.target.value)}
                aria-label="Filter directions by lifecycle status"
                className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
              >
                <option value="all">All Statuses ({templates.length})</option>
                <option value="published">Published</option>
                <option value="staging">Staging QA</option>
                <option value="draft">Draft</option>
                <option value="retired">Retired</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
              {filteredAdminTemplates.map((tpl) => {
                const selected = editingTplId === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border p-3 space-y-2 transition-colors ${
                      selected
                        ? "border-theme-accent bg-theme-elevated"
                        : "border-theme-main bg-theme-main/60 hover:bg-theme-elevated/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => selectTemplateForEdit(tpl)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-theme-main truncate">{tpl.name}</div>
                        <div className="text-[11px] font-mono text-theme-muted">
                          v{tpl.version} · {tpl.layoutId} · {tpl.tierAccess.toUpperCase()}
                        </div>
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase shrink-0 ${
                          STATUS_BADGES[tpl.status]
                        }`}
                      >
                        {tpl.status}
                      </span>
                    </div>

                    {canMutate && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-theme-main/60">
                        {tpl.status !== "published" && (
                          <button
                            type="button"
                            onClick={() => handleTransitionStatus(tpl.id, "published")}
                            className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300 cursor-pointer"
                          >
                            Publish
                          </button>
                        )}
                        {tpl.status === "draft" && (
                          <button
                            type="button"
                            onClick={() => handleTransitionStatus(tpl.id, "staging")}
                            className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 cursor-pointer"
                          >
                            Stage QA
                          </button>
                        )}
                        {tpl.status === "published" && (
                          <button
                            type="button"
                            onClick={() => handleTransitionStatus(tpl.id, "retired")}
                            className="rounded border border-orange-500/40 bg-orange-500/10 px-2 py-0.5 text-[10px] font-mono font-bold text-orange-300 cursor-pointer"
                          >
                            Retire
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="ml-auto text-theme-muted hover:text-red-400 cursor-pointer"
                          title="Delete direction"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Direction Editor + Live Sample Brand DNA Staging Preview (7 cols) */}
          <div className="xl:col-span-7 space-y-4">
            {/* Live Multi-Brand QA Preview */}
            <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-theme-main">
                  <Eye className="w-3.5 h-3.5 text-theme-accent" />
                  <span>Live Staging Preview Across Sample Tenant Brand DNA</span>
                </div>
                <select
                  value={sampleProfileId}
                  onChange={(e) => setSampleProfileId(e.target.value)}
                  className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1 text-xs text-theme-main"
                >
                  {SAMPLE_BRAND_PROFILES.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl bg-zinc-950 p-4 flex items-center justify-center">
                <div className="w-full max-w-[300px] shadow-xl rounded overflow-hidden">
                  <NeutralArtboard
                    spec={stagingPreviewConfig.spec}
                    format={stagingPreviewConfig.format}
                    palette={stagingPreviewConfig.palette}
                    identity={stagingPreviewConfig.identity}
                  />
                </div>
              </div>
            </div>

            {/* Editor Form */}
            <form
              onSubmit={handleSaveTemplate}
              className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                  {editingTplId ? `Editing Direction (v${currentEditedTemplate?.version ?? 1})` : "Create New Direction"}
                </h3>
                {currentEditedTemplate?.versionHistory && (
                  <button
                    type="button"
                    onClick={() => setShowVersionHistory((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-theme-muted hover:text-theme-main cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    Version History ({currentEditedTemplate.versionHistory.length})
                  </button>
                )}
              </div>

              {showVersionHistory && currentEditedTemplate?.versionHistory && (
                <div className="rounded-xl border border-theme-main bg-theme-main p-3 space-y-1.5 max-h-40 overflow-y-auto text-[11px] font-mono">
                  {currentEditedTemplate.versionHistory.map((vh) => (
                    <div key={vh.version} className="flex justify-between gap-2 text-theme-muted">
                      <span>
                        v{vh.version} ({vh.status}) — {vh.note || "Updated"}
                      </span>
                      <span>{vh.updatedBy}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Direction Name
                  </label>
                  <input
                    required
                    value={tplForm.name}
                    onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Collection / Drop
                  </label>
                  <select
                    value={tplForm.collectionId}
                    onChange={(e) => setTplForm({ ...tplForm, collectionId: e.target.value })}
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                  >
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Editorial Summary
                </label>
                <input
                  value={tplForm.summary}
                  onChange={(e) => setTplForm({ ...tplForm, summary: e.target.value })}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                />
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-theme-main">Direction industry assignments</legend>
                <div className="flex flex-wrap gap-3">{(metadata.industries || []).map((industry: { id: string; label: string }) => <label key={industry.id} className="flex items-center gap-1 text-xs text-theme-main"><input type="checkbox" checked={tplForm.recommendedIndustries.includes(industry.id)} onChange={(e) => setTplForm({ ...tplForm, recommendedIndustries: e.target.checked ? [...tplForm.recommendedIndustries, industry.id] : tplForm.recommendedIndustries.filter((id) => id !== industry.id) })} />{industry.label}</label>)}</div>
              </fieldset>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Composition Family
                  </label>
                  <select
                    value={tplForm.compositionFamilyId}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, compositionFamilyId: e.target.value })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    {(metadata?.compositionFamilies || []).map((cf: any) => (
                      <option key={cf.id} value={cf.id}>
                        {cf.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Layout Archetype
                  </label>
                  <select
                    value={tplForm.layoutId}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, layoutId: e.target.value as BrandRoomLayoutId })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    {[
                      "split_showcase",
                      "swiss_editorial",
                      "illustrated_story",
                      "product_release_grid",
                      "monolith_quote",
                      "brutalist_typo",
                      "diagram_explainer",
                      "manifesto_column",
                      "kinetic_poster",
                      "cinematic_banner",
                      "collage_poster",
                      "spotlight_metric",
                    ].map((lid) => (
                      <option key={lid} value={lid}>
                        {lid}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Tier Access
                  </label>
                  <select
                    value={tplForm.tierAccess}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        tierAccess: e.target.value as BrandCreativeTierAccess,
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    <option value="free">Starter (Included)</option>
                    <option value="pro">Brand Pro Only</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Lifecycle Status
                  </label>
                  <select
                    value={tplForm.status}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        status: e.target.value as BrandCreativeTemplateStatus,
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    <option value="draft">Draft (Hidden)</option>
                    <option value="staging">Staging QA (Hidden)</option>
                    <option value="published">Published (Live)</option>
                    <option value="retired">Retired</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Default Format
                  </label>
                  <select
                    value={tplForm.defaultFormatId}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        defaultFormatId: e.target.value as BrandCreativeFormatId,
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    {(metadata?.formats || []).map((f: BrandCreativeFormatMeta) => (
                      <option key={f.id} value={f.id}>
                        {f.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Default Treatment
                  </label>
                  <select
                    value={tplForm.defaultTreatmentId}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        defaultTreatmentId: e.target.value as BrandCreativeTreatmentId,
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    {(metadata?.treatments || []).map((tr: any) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Default Illustration Scene
                  </label>
                  <select
                    value={tplForm.defaultIllustrationId}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        defaultIllustrationId: e.target.value as BrandRoomIllustrationId,
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    {ILLUSTRATION_OPTIONS.map((ill) => (
                      <option key={ill.id} value={ill.id}>
                        {ill.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Motion Preset (Optional)
                  </label>
                  <select
                    value={tplForm.motionPresetId}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, motionPresetId: e.target.value })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1.5 text-xs text-theme-main"
                  >
                    <option value="">Static Graphic Only</option>
                    {(metadata?.motionPresets || []).map((mp: any) => (
                      <option key={mp.id} value={mp.id}>
                        {mp.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-[10px] font-mono uppercase text-theme-muted">
                  Supported Output Formats
                </legend>
                <div className="flex flex-wrap gap-2.5">
                  {(metadata?.formats || []).map((f: BrandCreativeFormatMeta) => {
                    const checked = tplForm.supportedFormats.includes(f.id);
                    return (
                      <label key={f.id} className="flex items-center gap-1.5 text-xs text-theme-main cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...tplForm.supportedFormats, f.id]
                              : tplForm.supportedFormats.filter((x) => x !== f.id);
                            const safeNext = next.length > 0 ? next : [tplForm.defaultFormatId];
                            setTplForm({
                              ...tplForm,
                              supportedFormats: safeNext,
                              defaultFormatId: safeNext.includes(tplForm.defaultFormatId)
                                ? tplForm.defaultFormatId
                                : safeNext[0],
                            });
                          }}
                        />
                        <span>{f.shortLabel}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5 text-xs text-theme-main cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplForm.featured}
                    onChange={(e) => setTplForm({ ...tplForm, featured: e.target.checked })}
                  />
                  <span>Featured direction</span>
                </label>
                <label className="flex items-center gap-1.5 text-xs text-theme-main cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplForm.supportsImageSlot}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, supportsImageSlot: e.target.checked })
                    }
                  />
                  <span>Enable brand photo URL slot</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Eyebrow Token Template
                  </label>
                  <input
                    value={tplForm.eyebrowTemplate}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, eyebrowTemplate: e.target.value })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs font-mono text-theme-main"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Headline Token Template
                  </label>
                  <input
                    value={tplForm.headlineTemplate}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, headlineTemplate: e.target.value })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs font-mono text-theme-main"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Subheadline Token Template
                  </label>
                  <input
                    value={tplForm.subheadlineTemplate}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, subheadlineTemplate: e.target.value })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs font-mono text-theme-main"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    CTA Button Label
                  </label>
                  <input
                    value={tplForm.ctaLabel}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, ctaLabel: e.target.value })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Version Note
                </label>
                <input
                  value={tplForm.versionNote}
                  onChange={(e) => setTplForm({ ...tplForm, versionNote: e.target.value })}
                  placeholder="Reason for edit..."
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                />
              </div>

              {canMutate && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{editingTplId ? "Save Direction Version" : "Create Direction"}</span>
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* COLLECTIONS TAB */}
      {subTab === "collections" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-2.5">
            {collections.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-theme-main bg-theme-card p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-theme-main">{c.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${
                        STATUS_BADGES[c.status]
                      }`}
                    >
                      {c.status}
                    </span>
                    {c.isPack && (
                      <span className="px-2 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-[10px] font-mono uppercase text-sky-300">
                        Coordinated Pack
                      </span>
                    )}
                    {c.featured && (
                      <span className="px-2 py-0.5 rounded border border-theme-accent/40 bg-theme-accent/10 text-[10px] font-mono uppercase text-theme-accent">
                        Featured
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-theme-muted">
                    {c.seasonLabel}
                    {c.releaseAt ? ` · Drop: ${new Date(c.releaseAt).toLocaleDateString()}` : ""}
                    {c.retireAt ? ` · Ends: ${new Date(c.retireAt).toLocaleDateString()}` : ""}
                  </div>
                  <p className="text-xs text-theme-muted">{c.description}</p>
                </div>

                {canMutate && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingColId(c.id);
                        setColForm({
                          name: c.name,
                          seasonLabel: c.seasonLabel,
                          description: c.description,
                          status: c.status,
                          featured: c.featured,
                          displayOrder: c.displayOrder,
                          recommendedIndustries: c.recommendedIndustries,
                          isPack: Boolean(c.isPack),
                          releaseAt: c.releaseAt?.slice(0, 16) || "",
                          retireAt: c.retireAt?.slice(0, 16) || "",
                        });
                      }}
                      className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1 text-xs font-semibold text-theme-main cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {canMutate && (
            <form
              onSubmit={handleSaveCollection}
              className="lg:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3"
            >
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                {editingColId ? "Edit Collection / Drop" : "Create Collection / Drop"}
              </h3>
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Collection Name
                </label>
                <input
                  required
                  value={colForm.name}
                  onChange={(e) => setColForm({ ...colForm, name: e.target.value })}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Season / Drop Label
                </label>
                <input
                  value={colForm.seasonLabel}
                  onChange={(e) => setColForm({ ...colForm, seasonLabel: e.target.value })}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={colForm.description}
                  onChange={(e) => setColForm({ ...colForm, description: e.target.value })}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Status
                  </label>
                  <select
                    value={colForm.status}
                    onChange={(e) =>
                      setColForm({
                        ...colForm,
                        status: e.target.value as BrandCreativeTemplateStatus,
                      })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                  >
                    <option value="draft">Draft</option>
                    <option value="staging">Staging</option>
                    <option value="published">Published</option>
                    <option value="retired">Retired</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                    Order
                  </label>
                  <input
                    type="number"
                    value={colForm.displayOrder}
                    onChange={(e) =>
                      setColForm({ ...colForm, displayOrder: Number(e.target.value || 0) })
                    }
                    className="w-full rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs text-theme-main"
                  />
                </div>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-theme-main">Industry assignments</legend>
                <div className="flex flex-wrap gap-3">{(metadata.industries || []).map((industry: { id: string; label: string }) => <label key={industry.id} className="flex items-center gap-1 text-xs text-theme-main"><input type="checkbox" checked={colForm.recommendedIndustries.includes(industry.id)} onChange={(e) => setColForm({ ...colForm, recommendedIndustries: e.target.checked ? [...colForm.recommendedIndustries, industry.id] : colForm.recommendedIndustries.filter((id) => id !== industry.id) })} />{industry.label}</label>)}</div>
              </fieldset>
              <label className="flex items-center gap-2 text-xs text-theme-main"><input type="checkbox" checked={colForm.isPack} onChange={(e) => setColForm({ ...colForm, isPack: e.target.checked })} /> Coordinated creative pack</label>
              <label className="flex items-center gap-2 text-xs text-theme-main"><input type="checkbox" checked={colForm.featured} onChange={(e) => setColForm({ ...colForm, featured: e.target.checked })} /> Featured collection</label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-theme-main">Release (UTC)<input type="datetime-local" value={colForm.releaseAt} onChange={(e) => setColForm({ ...colForm, releaseAt: e.target.value })} className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1 text-theme-main" /></label>
                <label className="text-xs text-theme-main">Retire (UTC)<input type="datetime-local" value={colForm.retireAt.slice(0, 16)} onChange={(e) => setColForm({ ...colForm, retireAt: e.target.value })} className="w-full rounded-lg border border-theme-main bg-theme-main px-2 py-1 text-theme-main" /></label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                {editingColId && (
                  <button
                    type="button"
                    onClick={() => setEditingColId(null)}
                    className="rounded-lg border border-theme-main px-3 py-1.5 text-xs text-theme-muted cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-lg bg-theme-accent px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {editingColId ? "Save Collection" : "Create Collection"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* AUDIT TAB */}
      {subTab === "audit" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-theme-muted">No catalog governance actions logged yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-theme-accent">{log.action}</span>{" "}
                  <span className="text-theme-main">{log.targetName}</span>
                </div>
                <div className="text-[11px] font-mono text-theme-muted">
                  {log.adminEmail} · {new Date(log.createdAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      )}
        </div>
      )}
    </div>
  );
};
