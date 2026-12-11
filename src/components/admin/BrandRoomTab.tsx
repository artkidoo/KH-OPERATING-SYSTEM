import React, { useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Download,
  FileImage,
  FileText,
  Layers,
  CheckCircle2,
  Plus,
  Copy,
  Check,
  RefreshCw,
  ShieldAlert,
  Eye,
  Grid,
  Wand2,
  Palette,
  PhoneCall,
  Mail,
  MapPin,
  Globe,
  AlertCircle,
  Share2,
  Repeat,
  Film,
  Calendar,
  Compass,
} from "lucide-react";
import { api } from "../../services/api";
import { BrandRoomSkeleton } from "../skeletons/ModuleSkeletons";
import {
  BrandRoomAsset,
  BrandRoomAssetStatus,
  BrandRoomBrandKit,
  BrandRoomCategoryId,
  BrandRoomCategoryMeta,
  BrandRoomCollection,
  BrandRoomContactTreatmentId,
  BrandRoomContactTreatmentMeta,
  BrandRoomContentIdea,
  BrandRoomContentPlanItem,
  BrandRoomCuratedPillarMeta,
  BrandRoomDailyRecommendation,
  BrandRoomFormatId,
  BrandRoomFormatMeta,
  BrandRoomIdeaRecord,
  BrandRoomIdeaStatus,
  BrandRoomIllustrationId,
  BrandRoomIllustrationMeta,
  BrandRoomIndustryMeta,
  BrandRoomIndustryType,
  BrandRoomLayoutId,
  BrandRoomLayoutMeta,
  BrandRoomMemoryDiagnostics,
  BrandRoomMotionComposition,
  BrandRoomMotionDirectionMeta,
  BrandRoomMotionPresetMeta,
  BrandRoomPaletteMeta,
  BrandRoomPlatformChannel,
  BrandRoomSeriesMeta,
  BrandRoomSimilarityWarning,
  SystemAdminRole,
} from "../../types";
import { KeedohubBrandCard } from "../KeedohubLogo";
import {
  BrandRoomArtboard,
  downloadBrandRoomJpeg,
  downloadBrandRoomPdf,
  downloadBrandRoomPng,
  downloadBrandRoomSvg,
} from "./brandRoomRenderer";
import { BrandRoomShareModal } from "./BrandRoomShareModal";
import { BrandRoomOverview, StudioDestination } from "./brand-room/BrandRoomOverview";
import { BrandRoomContentPlanner } from "./brand-room/BrandRoomContentPlanner";
import { BrandRoomMotionStage } from "./brand-room/BrandRoomMotionStage";
import { BrandRoomLibraryResources } from "./brand-room/BrandRoomLibraryResources";

interface BrandRoomTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

type InspectorSection = "brief" | "copy" | "variants";

const FALLBACK_KIT: BrandRoomBrandKit = {
  brandName: "KEEDOHUB",
  tagline: "Creative Infrastructure for Artists & Businesses",
  officialEmail: "official_keedohub@gmail.com",
  emailConfirmedByOwner: false,
  phoneNumber: "+234-810-446-5924",
  whatsappNumber: "+234-810-446-5924",
  whatsappUrl: "https://wa.me/2348104465924",
  location: "Lagos, Nigeria",
  websiteUrl: "https://keedohub.com.ng",
  instagramHandle: "",
  xHandle: "",
  linkedinHandle: "",
  youtubeHandle: "",
  logoVariant: "official_kh",
};

function LayoutMiniGlyph({ layoutId }: { layoutId: BrandRoomLayoutId }) {
  switch (layoutId) {
    case "illustrated_story":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-[var(--bento-border)] bg-transparent">
          <rect x="3" y="3" width="30" height="10" fill="currentColor" opacity="0.28" />
          <circle cx="18" cy="8" r="3" fill="currentColor" opacity="0.85" />
          <rect x="3" y="16" width="22" height="2.5" fill="var(--bento-text)" opacity="0.85" />
          <rect x="3" y="20" width="14" height="2" fill="var(--bento-muted)" opacity="0.65" />
        </svg>
      );
    case "split_showcase":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-[var(--bento-border)] bg-transparent">
          <rect x="20" y="0" width="16" height="26" fill="currentColor" opacity="0.22" />
          <line x1="20" y1="0" x2="20" y2="26" stroke="currentColor" strokeWidth="1.5" />
          <rect x="3" y="7" width="13" height="3" fill="var(--bento-text)" opacity="0.85" />
          <circle cx="28" cy="13" r="5" fill="currentColor" opacity="0.6" />
        </svg>
      );
    case "brutalist_typo":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-[var(--bento-border)] bg-transparent">
          <rect x="3" y="4" width="30" height="2" fill="var(--bento-text)" opacity="0.9" />
          <rect x="3" y="9" width="20" height="4" fill="var(--bento-text)" opacity="0.85" />
          <rect x="3" y="15" width="16" height="4" fill="currentColor" opacity="0.85" />
          <rect x="23" y="8" width="10" height="10" fill="currentColor" opacity="0.3" />
        </svg>
      );
    case "diagram_explainer":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-[var(--bento-border)] bg-transparent">
          <rect x="4" y="4" width="9" height="7" fill="currentColor" opacity="0.45" />
          <rect x="23" y="4" width="9" height="7" fill="currentColor" opacity="0.7" />
          <line x1="13" y1="7.5" x2="23" y2="7.5" stroke="var(--bento-text)" strokeWidth="1" />
          <rect x="4" y="16" width="24" height="3" fill="var(--bento-text)" opacity="0.85" />
          <rect x="4" y="21" width="16" height="2" fill="var(--bento-muted)" opacity="0.6" />
        </svg>
      );
    case "kinetic_poster":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-[var(--bento-border)] bg-transparent">
          <polygon points="16,0 36,0 36,20 8,26" fill="currentColor" opacity="0.22" />
          <line x1="0" y1="22" x2="36" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <rect x="4" y="6" width="14" height="3" fill="var(--bento-text)" opacity="0.85" />
          <rect x="4" y="11" width="10" height="2" fill="var(--bento-muted)" opacity="0.65" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-[var(--bento-border)] bg-transparent">
          <line x1="4" y1="5" x2="32" y2="5" stroke="var(--bento-muted)" strokeWidth="0.7" opacity="0.5" />
          <rect x="22" y="7" width="10" height="9" fill="currentColor" opacity="0.3" />
          <rect x="4" y="8" width="15" height="3" fill="var(--bento-text)" opacity="0.85" />
          <rect x="4" y="13" width="14" height="2" fill="var(--bento-muted)" opacity="0.65" />
          <rect x="4" y="19" width="11" height="3.5" fill="currentColor" />
        </svg>
      );
  }
}

export const BrandRoomTab: React.FC<BrandRoomTabProps> = ({
  currentUserRole,
  onRefreshStats,
}) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [destination, setDestination] = useState<StudioDestination>("overview");
  const [inspectorSection, setInspectorSection] = useState<InspectorSection>("brief");

  // Catalog metadata
  const [categories, setCategories] = useState<BrandRoomCategoryMeta[]>([]);
  const [curatedPillars, setCuratedPillars] = useState<BrandRoomCuratedPillarMeta[]>([]);
  const [formats, setFormats] = useState<BrandRoomFormatMeta[]>([]);
  const [layouts, setLayouts] = useState<BrandRoomLayoutMeta[]>([]);
  const [illustrations, setIllustrations] = useState<BrandRoomIllustrationMeta[]>([]);
  const [contactTreatments, setContactTreatments] = useState<BrandRoomContactTreatmentMeta[]>([]);
  const [seriesList, setSeriesList] = useState<BrandRoomSeriesMeta[]>([]);
  const [palettes, setPalettes] = useState<BrandRoomPaletteMeta[]>([]);
  const [industries, setIndustries] = useState<BrandRoomIndustryMeta[]>([]);
  const [platforms, setPlatforms] = useState<BrandRoomPlatformChannel[]>([]);
  const [motionPresets, setMotionPresets] = useState<BrandRoomMotionPresetMeta[]>([]);
  const [motionDirections, setMotionDirections] = useState<BrandRoomMotionDirectionMeta[]>([]);
  const [brandKit, setBrandKit] = useState<BrandRoomBrandKit>(FALLBACK_KIT);

  // Domain records
  const [collections, setCollections] = useState<BrandRoomCollection[]>([]);
  const [assets, setAssets] = useState<BrandRoomAsset[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<BrandRoomIdeaRecord[]>([]);
  const [planItems, setPlanItems] = useState<BrandRoomContentPlanItem[]>([]);
  const [motionCompositions, setMotionCompositions] = useState<BrandRoomMotionComposition[]>([]);
  const [overviewRecommendations, setOverviewRecommendations] = useState<BrandRoomDailyRecommendation[]>([]);
  const [memoryDiagnostics, setMemoryDiagnostics] = useState<BrandRoomMemoryDiagnostics | null>(null);

  // UI operational states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingKit, setSavingKit] = useState(false);
  const [composing, setComposing] = useState(false);
  const [repurposing, setRepurposing] = useState(false);
  const [generatingIdeas, setGeneratingIdeas] = useState(false);
  const [savingIdeaId, setSavingIdeaId] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Share & Export Modal State
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareTargetAsset, setShareTargetAsset] = useState<BrandRoomAsset | null>(null);

  // Motion draft seed handoff (from Planner / Vector Kits)
  const [motionDraftSeed, setMotionDraftSeed] = useState<Partial<BrandRoomMotionComposition> | null>(null);

  // Studio Composer Form State
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [title, setTitle] = useState("Creative Infrastructure Flagship Card");
  const [category, setCategory] = useState<BrandRoomCategoryId>("platform_awareness");
  const [collectionId, setCollectionId] = useState<string>("");
  const [objective, setObjective] = useState("Establish KeedoHub positioning as Creative Infrastructure");
  const [targetAudience, setTargetAudience] = useState("Artists & Businesses");
  const [topic, setTopic] = useState("Creative Infrastructure for Serious Execution");
  const [keyMessage, setKeyMessage] = useState(
    "Replace scattered folders and ad-hoc chats with persistent Creative OS workflows."
  );
  const [formatId, setFormatId] = useState<BrandRoomFormatId>("ig_feed");
  const [layoutId, setLayoutId] = useState<BrandRoomLayoutId>("illustrated_story");
  const [illustrationId, setIllustrationId] = useState<BrandRoomIllustrationId>("membership_ecosystem");
  const [contactTreatment, setContactTreatment] = useState<BrandRoomContactTreatmentId>("cta_footer");
  const [paletteId, setPaletteId] = useState<string>("keedo_crimson_obsidian");
  const [eyebrow, setEyebrow] = useState("KEEDOHUB · CREATIVE INFRASTRUCTURE");
  const [headline, setHeadline] = useState("One Operating Hub for Sound, Brand & Delivery.");
  const [subheadline, setSubheadline] = useState(
    "Persistent DNA, studio production, and release sequencing inside a unified workspace."
  );
  const [bodyCopy, setBodyCopy] = useState(
    "Built for independent music artists and growing businesses who ship consistently."
  );
  const [ctaLabel, setCtaLabel] = useState("Explore KeedoHub");
  const [caption, setCaption] = useState(
    "Your creative work deserves infrastructure, not scattered tabs.\n\nStep inside KeedoHub — Artist OS + Brand OS."
  );
  const [hashtagsText, setHashtagsText] = useState("#KeedoHub, #CreativeOS, #ArtistOS, #BrandOS");
  const [altText, setAltText] = useState("KeedoHub editorial campaign artwork");
  const [seriesTitle, setSeriesTitle] = useState("KeedoHub Explained");
  const [suggestedTiming, setSuggestedTiming] = useState("Tuesday · 11:00 WAT");
  const [scheduledDate, setScheduledDate] = useState("");
  const [aiSource, setAiSource] = useState<"gemini" | "editorial_engine" | "manual">("manual");
  const [variants, setVariants] = useState<BrandRoomAsset["variants"]>([]);
  const [similarityWarnings, setSimilarityWarnings] = useState<BrandRoomSimilarityWarning[]>([]);
  const [showGuides, setShowGuides] = useState(false);

  // Idea Generator Batch State
  type GeneratedIdeaItem = BrandRoomContentIdea & {
    pillar?: string;
    problemSolved?: string;
    culturalContext?: string;
    similarityScore?: number;
    similarityWarnings?: BrandRoomSimilarityWarning[];
    source?: string;
  };
  const [ideas, setIdeas] = useState<GeneratedIdeaItem[]>([]);
  const [ideaSeedOffset, setIdeaSeedOffset] = useState<number>(0);

  // Brand Kit Form
  const [kitForm, setKitForm] = useState<BrandRoomBrandKit>(FALLBACK_KIT);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [metaRes, colRes, assetRes, kitRes, savedRes, planRes, motionRes, recRes] =
        await Promise.all([
          api.admin.brandRoom.getMeta(),
          api.admin.brandRoom.listCollections(),
          api.admin.brandRoom.listAssets(),
          api.admin.brandRoom.getBrandKit(),
          api.admin.brandRoom.listSavedIdeas(),
          api.admin.brandRoom.listContentPlans(),
          api.admin.brandRoom.listMotionCompositions(),
          api.admin.brandRoom.getWeeklyRecommendations({ industry: "keedohub_platform" }),
        ]);

      setCategories(metaRes.categories || []);
      setCuratedPillars(metaRes.curatedPillars || []);
      setFormats(metaRes.formats || []);
      setLayouts(metaRes.layouts || []);
      setIllustrations(metaRes.illustrations || []);
      setContactTreatments(metaRes.contactTreatments || []);
      setSeriesList(metaRes.series || []);
      setPalettes(metaRes.palettes || []);
      setIndustries(metaRes.industries || []);
      setPlatforms(metaRes.platforms || []);
      setMotionPresets(metaRes.motionPresets || []);
      setMotionDirections(metaRes.motionDirections || []);
      setMemoryDiagnostics(savedRes.memoryDiagnostics || metaRes.memoryDiagnostics || null);

      const resolvedKit = kitRes.brandKit || metaRes.brandKit || FALLBACK_KIT;
      setBrandKit(resolvedKit);
      setKitForm(resolvedKit);
      setCollections(colRes.collections || []);
      setAssets(assetRes.assets || []);
      setSavedIdeas(savedRes.ideas || []);
      setPlanItems(planRes.items || []);
      setMotionCompositions(motionRes.compositions || []);
      setOverviewRecommendations(recRes.recommendations || []);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load Brand Room Studio." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const currentFormat = useMemo(
    () =>
      formats.find((f) => f.id === formatId) ||
      formats[0] || {
        id: "ig_feed" as BrandRoomFormatId,
        label: "Instagram Square (1:1)",
        channel: "Instagram",
        aspectRatio: "1:1",
        width: 1080,
        height: 1080,
        usageNote: "Square editorial card",
      },
    [formats, formatId]
  );

  const currentPalette = useMemo(
    () =>
      palettes.find((p) => p.id === paletteId) ||
      palettes[0] || {
        id: "keedo_crimson_obsidian",
        name: "Crimson Obsidian",
        background: "#0B0C10",
        surface: "#14161D",
        accent: "#E11D48",
        textPrimary: "#F8FAFC",
        textMuted: "#94A3B8",
      },
    [palettes, paletteId]
  );

  const currentCategoryMeta = useMemo(
    () => categories.find((c) => c.id === category),
    [categories, category]
  );

  const editingAsset = useMemo(
    () => assets.find((a) => a.id === editingAssetId) || null,
    [assets, editingAssetId]
  );

  const loadAssetIntoStudio = (asset: BrandRoomAsset) => {
    setEditingAssetId(asset.id);
    setTitle(asset.title);
    setCategory(asset.category);
    setCollectionId(asset.collectionId || "");
    setObjective(asset.objective);
    setTargetAudience(asset.targetAudience);
    setTopic(asset.topic);
    setKeyMessage(asset.keyMessage);
    setFormatId(asset.formatId);
    setLayoutId(asset.layoutId);
    setIllustrationId(asset.illustrationId || "creative_ops_pipeline");
    setContactTreatment(asset.contactTreatment || "cta_footer");
    setPaletteId(asset.paletteId);
    setEyebrow(asset.eyebrow);
    setHeadline(asset.headline);
    setSubheadline(asset.subheadline);
    setBodyCopy(asset.bodyCopy);
    setCtaLabel(asset.ctaLabel);
    setCaption(asset.caption);
    setHashtagsText((asset.hashtags || []).join(", "));
    setAltText(asset.altText || "");
    setSeriesTitle(asset.seriesTitle || "");
    setSuggestedTiming(asset.suggestedTiming || "");
    setScheduledDate(asset.scheduledDate || "");
    setAiSource(asset.aiSource || "manual");
    setVariants(asset.variants || []);
    setDestination("studio");
    setNotice({ type: "info", text: `Opened "${asset.title}" in Studio Composer.` });
  };

  const loadIdeaIntoStudio = (idea: BrandRoomContentIdea) => {
    setEditingAssetId(null);
    setTitle(idea.title);
    setCategory(idea.category);
    setObjective(idea.objective);
    setTargetAudience(idea.targetAudience);
    setTopic(idea.topic);
    setKeyMessage(idea.keyMessage);
    setFormatId(idea.formatId);
    setLayoutId(idea.layoutId);
    setIllustrationId(idea.illustrationId);
    setContactTreatment(idea.contactTreatment);
    if (palettes.some((p) => p.id === idea.paletteId)) {
      setPaletteId(idea.paletteId);
    }
    setEyebrow(`${brandKit.brandName || "KEEDOHUB"} · ${idea.seriesTitle.toUpperCase()}`);
    setHeadline(idea.headline);
    setSubheadline(idea.subheadline);
    setBodyCopy(idea.bodyCopy || idea.keyMessage);
    setCtaLabel(idea.ctaLabel || "Explore KeedoHub");
    setCaption(idea.caption);
    setHashtagsText(idea.hashtags.join(", "));
    setAltText(`${idea.title} editorial artwork`);
    setSeriesTitle(idea.seriesTitle);
    setSuggestedTiming(idea.suggestedTiming);
    setSimilarityWarnings((idea as any).similarityWarnings || []);
    setAiSource("editorial_engine");
    setVariants([]);
    setDestination("studio");
    setNotice({ type: "success", text: `Loaded "${idea.title}" into Studio Composer.` });
  };

  const developRecommendationInStudio = (rec: BrandRoomDailyRecommendation) => {
    setEditingAssetId(null);
    setTitle(rec.title);
    setCategory(rec.category);
    setObjective(`${rec.pillarLabel} · ${rec.recommendedTiming}`);
    setTopic(rec.title);
    setKeyMessage(rec.creativeAngle);
    setFormatId(rec.formatId);
    setEyebrow(`${brandKit.brandName || "KEEDOHUB"} · ${rec.dayOfWeek.toUpperCase()}`);
    setHeadline(rec.hookHeadline);
    setSubheadline(rec.subheadline);
    setBodyCopy(rec.creativeAngle);
    setCtaLabel(rec.ctaLabel || "Explore System");
    setCaption(rec.captionStarter);
    setScheduledDate(rec.dateIso);
    setSuggestedTiming(rec.recommendedTiming);
    setAiSource("editorial_engine");
    setDestination("studio");
    setNotice({ type: "info", text: `Opened ${rec.dayOfWeek}'s brief in Studio Composer.` });
  };

  const resetStudioNew = (
    targetCollectionId?: string,
    defaultCat?: BrandRoomCategoryId,
    presetIllustrationId?: string
  ) => {
    setEditingAssetId(null);
    setTitle("New Studio Campaign Visual");
    if (targetCollectionId !== undefined) setCollectionId(targetCollectionId);
    if (defaultCat) setCategory(defaultCat);
    if (presetIllustrationId) setIllustrationId(presetIllustrationId as BrandRoomIllustrationId);
    setSimilarityWarnings([]);
    setAiSource("manual");
    setVariants([]);
    setInspectorSection("brief");
    setDestination("studio");
  };

  const handleGenerateIdeas = async (params: {
    category?: BrandRoomCategoryId | "";
    seriesId?: string;
    audience?: string;
    formatId?: BrandRoomFormatId | "";
    mode: "combinatorial" | "curated_library";
    bumpSeed: boolean;
  }) => {
    setGeneratingIdeas(true);
    try {
      const nextSeed = params.bumpSeed ? ideaSeedOffset + 1 : ideaSeedOffset;
      if (params.bumpSeed) setIdeaSeedOffset(nextSeed);
      const seriesName = seriesList.find((s) => s.id === params.seriesId)?.name;
      const res = await api.admin.brandRoom.generateIdeas({
        category: params.category || undefined,
        seriesTitle: seriesName || undefined,
        targetAudience: params.audience || undefined,
        formatId: params.formatId || undefined,
        count: 6,
        mode: params.mode,
        seedOffset: nextSeed,
      });
      setIdeas(res.ideas || []);
      if (res.memoryDiagnostics) setMemoryDiagnostics(res.memoryDiagnostics);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to generate content ideas." });
    } finally {
      setGeneratingIdeas(false);
    }
  };

  const handleSaveIdeaToBank = async (idea: BrandRoomContentIdea) => {
    if (!canMutate) return;
    setSavingIdeaId(idea.id);
    try {
      const res = await api.admin.brandRoom.saveIdea({ ...idea, status: "idea" });
      setSavedIdeas((prev) => [res.idea, ...prev]);
      setNotice({ type: "success", text: `Saved "${res.idea.title}" to Saved Idea Bank.` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save idea." });
    } finally {
      setSavingIdeaId(null);
    }
  };

  const handleUpdateSavedIdea = async (
    ideaId: string,
    patch: { status?: BrandRoomIdeaStatus; isFavorite?: boolean; isPinned?: boolean }
  ) => {
    if (!canMutate) return;
    try {
      const res = await api.admin.brandRoom.updateSavedIdea(ideaId, patch);
      setSavedIdeas((prev) => prev.map((it) => (it.id === res.idea.id ? res.idea : it)));
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to update saved idea." });
    }
  };

  const handleDeleteSavedIdea = async (ideaId: string) => {
    if (!canMutate) return;
    try {
      await api.admin.brandRoom.deleteSavedIdea(ideaId);
      setSavedIdeas((prev) => prev.filter((it) => it.id !== ideaId));
      setNotice({ type: "info", text: "Removed saved idea." });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to remove saved idea." });
    }
  };

  const handleQuickSaveIdeaDraft = async (idea: BrandRoomContentIdea) => {
    if (!canMutate) return;
    try {
      const res = await api.admin.brandRoom.createAsset({
        title: idea.title,
        category: idea.category,
        objective: idea.objective,
        targetAudience: idea.targetAudience,
        topic: idea.topic,
        keyMessage: idea.keyMessage,
        formatId: idea.formatId,
        layoutId: idea.layoutId,
        illustrationId: idea.illustrationId,
        contactTreatment: idea.contactTreatment,
        paletteId: idea.paletteId,
        eyebrow: `${brandKit.brandName || "KEEDOHUB"} · ${idea.seriesTitle.toUpperCase()}`,
        headline: idea.headline,
        subheadline: idea.subheadline,
        bodyCopy: idea.keyMessage,
        ctaLabel: idea.ctaLabel || "Explore KeedoHub",
        caption: idea.caption,
        hashtags: idea.hashtags,
        altText: `${idea.title} artwork`,
        seriesTitle: idea.seriesTitle,
        suggestedTiming: idea.suggestedTiming,
        aiAssisted: true,
        aiSource: "editorial_engine",
      });
      setAssets((prev) => [res.asset, ...prev]);
      setNotice({ type: "success", text: `Saved "${res.asset.title}" as draft in Visual Library.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save draft." });
    }
  };

  const handleAiCompose = async () => {
    if (!canMutate) return;
    setComposing(true);
    try {
      const res = await api.admin.brandRoom.aiCompose({
        category,
        topic: topic || title,
        objective,
        targetAudience,
        keyMessage,
        formatId,
        layoutId,
        illustrationId,
      });
      const c = res.composition;
      setEyebrow(c.eyebrow);
      setHeadline(c.headline);
      setSubheadline(c.subheadline);
      setBodyCopy(c.bodyCopy);
      setCtaLabel(c.ctaLabel);
      setCaption(c.caption);
      setHashtagsText((c.hashtags || []).join(", "));
      if (c.recommendedLayoutId) setLayoutId(c.recommendedLayoutId);
      if (c.recommendedIllustrationId) setIllustrationId(c.recommendedIllustrationId);
      if (c.recommendedContactTreatment) setContactTreatment(c.recommendedContactTreatment);
      if (c.recommendedPaletteId) setPaletteId(c.recommendedPaletteId);
      if (Array.isArray(c.variants)) setVariants(c.variants);
      setSimilarityWarnings(res.similarityWarnings || []);
      setAiSource(res.source);
      setNotice({
        type: "success",
        text: `Generated art direction & channel variants (${res.source === "gemini" ? "Gemini AI" : "Editorial Engine"}).`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Composition generation failed." });
    } finally {
      setComposing(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!canMutate) return;
    setSaving(true);
    try {
      const hashtags = hashtagsText.split(",").map((s) => s.trim()).filter(Boolean);
      const payload = {
        title: title.trim() || headline.slice(0, 48),
        collectionId: collectionId || undefined,
        category,
        objective,
        targetAudience,
        topic,
        keyMessage,
        formatId,
        layoutId,
        illustrationId,
        contactTreatment,
        paletteId,
        eyebrow,
        headline,
        subheadline,
        bodyCopy,
        ctaLabel,
        caption,
        hashtags,
        altText,
        seriesTitle: seriesTitle || undefined,
        suggestedTiming: suggestedTiming || undefined,
        scheduledDate: scheduledDate || undefined,
        aiAssisted: aiSource !== "manual",
        aiSource,
        variants,
      };
      if (editingAssetId) {
        const res = await api.admin.brandRoom.updateAsset(editingAssetId, payload);
        setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
        setNotice({ type: "success", text: `Saved updates to "${res.asset.title}".` });
      } else {
        const res = await api.admin.brandRoom.createAsset(payload);
        setAssets((prev) => [res.asset, ...prev]);
        setEditingAssetId(res.asset.id);
        setNotice({ type: "success", text: `Saved "${res.asset.title}" to Visual Library.` });
      }
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save asset." });
    } finally {
      setSaving(false);
    }
  };

  const handleRepurposeAsset = async (targetFormatId: BrandRoomFormatId, createSeparateAsset = false) => {
    if (!canMutate || !editingAssetId) return;
    setRepurposing(true);
    try {
      const res = await api.admin.brandRoom.repurposeAsset(editingAssetId, {
        targetFormatId,
        targetLayoutId: layoutId,
        createSeparateAsset,
      });
      setAssets((prev) => {
        const next = prev.map((a) => (a.id === res.asset.id ? res.asset : a));
        return res.clonedAsset ? [res.clonedAsset, ...next] : next;
      });
      setVariants(res.asset.variants || []);
      setFormatId(targetFormatId);
      setNotice({
        type: "success",
        text: res.clonedAsset
          ? `Cloned standalone ${targetFormatId} draft "${res.clonedAsset.title}".`
          : `Added ${targetFormatId} variant and updated live stage.`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Format repurpose failed." });
    } finally {
      setRepurposing(false);
    }
  };

  const handleStatusChange = async (assetId: string, nextStatus: BrandRoomAssetStatus) => {
    if (!canMutate) return;
    try {
      const res = await api.admin.brandRoom.updateStatus(assetId, nextStatus);
      setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
      setNotice({ type: "success", text: `Asset status updated to ${nextStatus.replace("_", " ")}.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Status update failed." });
    }
  };

  const handleDeleteAsset = async (asset: BrandRoomAsset) => {
    if (!canMutate) return;
    try {
      await api.admin.brandRoom.deleteAsset(asset.id);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      if (editingAssetId === asset.id) setEditingAssetId(null);
      setNotice({ type: "info", text: `Removed "${asset.title}".` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Delete failed." });
    }
  };

  const copyCaptionPack = async (
    packId: string,
    targetHeadline: string,
    targetCaption: string,
    targetHashtags: string
  ) => {
    const packText = `${targetHeadline}\n\n${targetCaption}\n\n${targetHashtags}`;
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(packText);
    }
    setCopiedId(packId);
    setTimeout(() => setCopiedId((cur) => (cur === packId ? null : cur)), 2000);
    setNotice({ type: "success", text: "Copied caption pack to clipboard." });
  };

  const handleExport = async (
    kind: "png" | "jpeg" | "svg" | "pdf" | "copy_pack",
    assetOverride?: BrandRoomAsset
  ) => {
    setExportingFormat(assetOverride ? `${assetOverride.id}-${kind}` : kind);
    try {
      const targetFmt = assetOverride
        ? formats.find((f) => f.id === assetOverride.formatId) || currentFormat
        : currentFormat;
      const targetPal = assetOverride
        ? palettes.find((p) => p.id === assetOverride.paletteId) || currentPalette
        : currentPalette;
      const targetCat = assetOverride
        ? categories.find((c) => c.id === assetOverride.category)
        : currentCategoryMeta;
      const targetTitle = assetOverride ? assetOverride.title : title;
      const targetHeadline = assetOverride ? assetOverride.headline : headline;
      const spec = {
        eyebrow: assetOverride ? assetOverride.eyebrow : eyebrow,
        headline: targetHeadline,
        subheadline: assetOverride ? assetOverride.subheadline : subheadline,
        bodyCopy: assetOverride ? assetOverride.bodyCopy : bodyCopy,
        ctaLabel: assetOverride ? assetOverride.ctaLabel : ctaLabel,
        layoutId: assetOverride ? assetOverride.layoutId : layoutId,
        illustrationId: assetOverride ? assetOverride.illustrationId : illustrationId,
        contactTreatment: assetOverride ? assetOverride.contactTreatment : contactTreatment,
        categoryLabel: targetCat?.label || "CREATIVE OS",
      };

      if (kind === "png") {
        await downloadBrandRoomPng(spec, targetFmt, targetPal, targetTitle, brandKit);
      } else if (kind === "jpeg") {
        await downloadBrandRoomJpeg(spec, targetFmt, targetPal, targetTitle, brandKit);
      } else if (kind === "svg") {
        downloadBrandRoomSvg(spec, targetFmt, targetPal, targetTitle, brandKit);
      } else if (kind === "pdf") {
        await downloadBrandRoomPdf(spec, targetFmt, targetPal, targetTitle, brandKit);
      } else {
        await copyCaptionPack(
          assetOverride?.id || "studio",
          targetHeadline,
          assetOverride ? assetOverride.caption : caption,
          assetOverride ? (assetOverride.hashtags || []).join(", ") : hashtagsText
        );
      }

      const targetId = assetOverride?.id || editingAssetId;
      if (targetId && canMutate) {
        const res = await api.admin.brandRoom.recordExport(targetId, {
          format: kind,
          width: targetFmt.width,
          height: targetFmt.height,
        });
        setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
      }
      if (kind !== "copy_pack") {
        setNotice({ type: "success", text: `Exported ${kind.toUpperCase()} (${targetFmt.width}×${targetFmt.height}px).` });
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || `Export (${kind}) failed.` });
    } finally {
      setExportingFormat(null);
    }
  };

  // Planner handlers
  const handleCreateContentPlan = async (
    payload: Partial<BrandRoomContentPlanItem> & { title: string }
  ): Promise<BrandRoomContentPlanItem | null> => {
    if (!canMutate) return null;
    try {
      const res = await api.admin.brandRoom.createContentPlan(payload);
      setPlanItems((prev) => [res.item, ...prev]);
      setNotice({ type: "success", text: `Scheduled "${res.item.title}" for ${res.item.scheduledDate}.` });
      return res.item;
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to create content plan entry." });
      return null;
    }
  };

  const handleUpdateContentPlan = async (itemId: string, updates: Partial<BrandRoomContentPlanItem>) => {
    if (!canMutate) return;
    try {
      const res = await api.admin.brandRoom.updateContentPlan(itemId, updates);
      setPlanItems((prev) => prev.map((p) => (p.id === res.item.id ? res.item : p)));
      setNotice({ type: "success", text: `Updated "${res.item.title}" (${res.item.status}).` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Plan update failed." });
    }
  };

  const handleDeleteContentPlan = async (itemId: string) => {
    if (!canMutate) return;
    try {
      await api.admin.brandRoom.deleteContentPlan(itemId);
      setPlanItems((prev) => prev.filter((p) => p.id !== itemId));
      setNotice({ type: "info", text: "Removed entry from Content Planner." });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to delete plan entry." });
    }
  };

  // Motion composition handlers
  const handleSaveMotionComposition = async (
    payload: Partial<BrandRoomMotionComposition> & { title: string },
    existingId?: string | null
  ): Promise<BrandRoomMotionComposition | null> => {
    if (!canMutate) return null;
    try {
      if (existingId) {
        const res = await api.admin.brandRoom.updateMotionComposition(existingId, payload);
        setMotionCompositions((prev) => prev.map((m) => (m.id === res.composition.id ? res.composition : m)));
        setNotice({ type: "success", text: `Saved motion piece "${res.composition.title}".` });
        return res.composition;
      } else {
        const res = await api.admin.brandRoom.createMotionComposition(payload);
        setMotionCompositions((prev) => [res.composition, ...prev]);
        setNotice({ type: "success", text: `Created motion piece "${res.composition.title}".` });
        return res.composition;
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save motion composition." });
      return null;
    }
  };

  const handleDeleteMotionComposition = async (id: string) => {
    if (!canMutate) return;
    try {
      await api.admin.brandRoom.deleteMotionComposition(id);
      setMotionCompositions((prev) => prev.filter((m) => m.id !== id));
      setNotice({ type: "info", text: "Deleted motion composition." });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to delete motion composition." });
    }
  };

  const handleSaveBrandKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setSavingKit(true);
    try {
      const res = await api.admin.brandRoom.updateBrandKit(kitForm);
      setBrandKit(res.brandKit);
      setKitForm(res.brandKit);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("keedohub:brand-kit-updated"));
      }
      setNotice({ type: "success", text: "Saved official KeedoHub Brand Kit & verified contacts." });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save Brand Kit." });
    } finally {
      setSavingKit(false);
    }
  };

  if (loading && categories.length === 0) {
    return <BrandRoomSkeleton />;
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* FROSTED OS STUDIO COMMAND HEADER & APPLICATION DOCK */}
      <div className="workspace-os-glass p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-theme-muted">
              <span className="text-[var(--accent-color)] font-bold uppercase tracking-[0.18em]">
                KeedoHub Creative Studio
              </span>
              <span>·</span>
              <span>Brand Room OS</span>
              <span>·</span>
              <span>{brandKit.location || "Lagos, Nigeria"}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-theme-main">
              Brand Room — Editorial Studio, Planner &amp; Motion Lab
            </h3>
            {!canMutate && (
              <p className="text-xs text-amber-500 flex items-center gap-1.5 pt-0.5">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Support access active: read-only browsing and export pack downloads enabled.</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canMutate && (
              <button
                type="button"
                onClick={() => resetStudioNew()}
                className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Artwork</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAll()}
              className="p-2.5 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Reload Brand Room Studio"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Frosted OS Destination Bar */}
        <nav
          aria-label="Brand Room studio sections"
          className="pt-3 border-t border-[var(--bento-border)] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {(
            [
              { id: "overview", label: "Studio Overview", count: null, icon: Compass },
              { id: "planner", label: "Content Planner", count: planItems.length, icon: Calendar },
              { id: "motion", label: "Motion Creative", count: motionCompositions.length, icon: Film },
              { id: "library", label: "Library & Resources", count: assets.length, icon: Layers },
              { id: "studio", label: "Studio Composer", count: null, icon: Wand2 },
              { id: "brand-kit", label: "Brand Kit", count: null, icon: Palette },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = destination === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDestination(tab.id)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-[var(--accent-color)]/60 bg-[var(--accent-color)]/12 text-theme-main shadow-sm"
                    : "border-transparent hover:border-[var(--bento-border)] hover:bg-theme-card/40 text-theme-muted hover:text-theme-main"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? "text-[var(--accent-color)]" : ""}`} />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span className="font-mono text-[10px] tabular-nums opacity-75">
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-2xl border backdrop-blur-md text-xs flex items-center justify-between gap-2 ${
            notice.type === "error"
              ? "bg-rose-500/10 border-rose-500/35 text-rose-500"
              : notice.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-500"
              : "bg-sky-500/10 border-sky-500/35 text-sky-500"
          }`}
        >
          <span className="font-medium">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-semibold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* DESTINATION 1: STUDIO OVERVIEW */}
      {destination === "overview" && (
        <BrandRoomOverview
          collections={collections}
          assets={assets}
          planItems={planItems}
          motionCompositions={motionCompositions}
          weeklyRecommendations={overviewRecommendations}
          formats={formats}
          palettes={palettes}
          brandKit={brandKit}
          memoryDiagnostics={memoryDiagnostics}
          canMutate={canMutate}
          onNavigate={(d) => setDestination(d)}
          onScheduleRecommendation={async (rec) => {
            await handleCreateContentPlan({
              title: rec.title,
              scheduledDate: rec.dateIso,
              platform: rec.platform,
              industry: rec.industry,
              formatId: rec.formatId,
              category: rec.category,
              status: "planned",
              objective: `${rec.pillarLabel} · ${rec.recommendedTiming}`,
              headline: rec.hookHeadline,
              creativeDirection: rec.creativeAngle,
              visualNote: rec.visualDirection,
              caption: rec.captionStarter,
              ctaLabel: rec.ctaLabel,
              recommendationId: rec.id,
            });
            setDestination("planner");
          }}
          onDevelopRecommendation={developRecommendationInStudio}
          onOpenAsset={loadAssetIntoStudio}
        />
      )}

      {/* DESTINATION 2: CONTENT PLANNER */}
      {destination === "planner" && (
        <BrandRoomContentPlanner
          planItems={planItems}
          assets={assets}
          motionCompositions={motionCompositions}
          industries={industries}
          platforms={platforms}
          formats={formats}
          categories={categories}
          canMutate={canMutate}
          onFetchRecommendations={async (params) => {
            const res = await api.admin.brandRoom.getWeeklyRecommendations(params);
            return res.recommendations || [];
          }}
          onCreatePlan={handleCreateContentPlan}
          onUpdatePlan={handleUpdateContentPlan}
          onDeletePlan={handleDeleteContentPlan}
          onOpenAssetInStudio={loadAssetIntoStudio}
          onDevelopRecommendationInStudio={developRecommendationInStudio}
          onAnimateRecommendationInMotion={(rec) => {
            setMotionDraftSeed({
              title: rec.title,
              directionId: rec.motionDirectionId || "kinetic_typo_ad",
              presetId: rec.motionPresetId || "kinetic_typography",
              eyebrow: `${brandKit.brandName || "KEEDOHUB"} · ${rec.dayOfWeek.toUpperCase()}`,
              headline: rec.hookHeadline,
              subheadline: rec.subheadline,
              ctaLabel: rec.ctaLabel,
              kineticWords: [rec.dayOfWeek.toUpperCase(), rec.platform.toUpperCase(), "LAUNCH"],
            });
            setDestination("motion");
          }}
          onRecordAssetPublication={async (assetId, payload) => {
            const res = await api.admin.brandRoom.recordPublication(assetId, payload);
            setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
            setNotice({ type: "success", text: `Logged manual publication record for ${payload.platform}.` });
            onRefreshStats?.();
          }}
        />
      )}

      {/* DESTINATION 3: MOTION CREATIVE */}
      {destination === "motion" && (
        <BrandRoomMotionStage
          compositions={motionCompositions}
          directions={motionDirections}
          presets={motionPresets}
          palettes={palettes}
          illustrations={illustrations}
          brandKit={brandKit}
          canMutate={canMutate}
          draftSeed={motionDraftSeed}
          onClearDraftSeed={() => setMotionDraftSeed(null)}
          onSaveComposition={handleSaveMotionComposition}
          onDeleteComposition={handleDeleteMotionComposition}
          onRecordExport={async (id, fmt) => {
            const res = await api.admin.brandRoom.recordMotionExport(id, fmt);
            setMotionCompositions((prev) =>
              prev.map((m) => (m.id === res.composition.id ? res.composition : m))
            );
          }}
          onScheduleInPlanner={async (comp) => {
            await handleCreateContentPlan({
              title: `${comp.title} (Motion)`,
              scheduledDate: new Date().toISOString().slice(0, 10),
              platform: comp.aspectRatio === "9:16" ? "TikTok" : comp.aspectRatio === "16:9" ? "LinkedIn" : "Instagram",
              industry: "keedohub_platform",
              formatId: comp.aspectRatio === "9:16" ? "ig_story" : comp.aspectRatio === "16:9" ? "linkedin_post" : "ig_feed",
              category: "feature_launch",
              status: "planned",
              headline: comp.headline,
              creativeDirection: `Motion Preset: ${comp.presetId} (${comp.durationSec}s, ${comp.aspectRatio})`,
              ctaLabel: comp.ctaLabel,
              linkedMotionId: comp.id,
            });
            setDestination("planner");
          }}
          onNotify={setNotice}
        />
      )}

      {/* DESTINATION 4: LIBRARY & CURATED RESOURCES */}
      {destination === "library" && (
        <BrandRoomLibraryResources
          collections={collections}
          assets={assets}
          categories={categories}
          curatedPillars={curatedPillars}
          formats={formats}
          layouts={layouts}
          illustrations={illustrations}
          seriesList={seriesList}
          palettes={palettes}
          brandKit={brandKit}
          savedIdeas={savedIdeas}
          ideas={ideas}
          memoryDiagnostics={memoryDiagnostics}
          canMutate={canMutate}
          generatingIdeas={generatingIdeas}
          savingIdeaId={savingIdeaId}
          exportingFormat={exportingFormat}
          copiedId={copiedId}
          onGenerateIdeas={handleGenerateIdeas}
          onSaveIdeaToBank={handleSaveIdeaToBank}
          onQuickSaveIdeaDraft={handleQuickSaveIdeaDraft}
          onUpdateSavedIdea={handleUpdateSavedIdea}
          onDeleteSavedIdea={handleDeleteSavedIdea}
          onCopyCaptionPack={copyCaptionPack}
          onOpenAssetInStudio={loadAssetIntoStudio}
          onOpenIdeaInStudio={loadIdeaIntoStudio}
          onNewVisualInStudio={resetStudioNew}
          onOpenIllustrationInMotion={(ilId) => {
            setMotionDraftSeed({
              title: `Motion Study · ${illustrations.find((i) => i.id === ilId)?.label || ilId}`,
              illustrationId: ilId as BrandRoomIllustrationId,
            });
            setDestination("motion");
          }}
          onOpenShareModal={(asset) => {
            setShareTargetAsset(asset);
            setShareModalOpen(true);
          }}
          onQuickExportPng={(asset) => handleExport("png", asset)}
          onUpdateAssetStatus={handleStatusChange}
          onDeleteAsset={handleDeleteAsset}
          onCreateCollection={async (payload) => {
            try {
              const res = await api.admin.brandRoom.createCollection(payload);
              setCollections((prev) => [res.collection, ...prev]);
              setNotice({ type: "success", text: `Collection "${res.collection.name}" created.` });
              return true;
            } catch (err: any) {
              setNotice({ type: "error", text: err?.message || "Failed to create collection." });
              return false;
            }
          }}
          onDeleteCollection={async (collectionId) => {
            await api.admin.brandRoom.deleteCollection(collectionId);
            setCollections((prev) => prev.filter((c) => c.id !== collectionId));
            setNotice({ type: "info", text: "Deleted collection." });
          }}
          onScheduleAssetInPlanner={async (asset) => {
            await handleCreateContentPlan({
              title: asset.title,
              scheduledDate: asset.scheduledDate || new Date().toISOString().slice(0, 10),
              platform: asset.formatId.includes("linkedin")
                ? "LinkedIn"
                : asset.formatId.includes("x_")
                ? "X"
                : "Instagram",
              industry: "keedohub_platform",
              formatId: asset.formatId,
              category: asset.category,
              status: asset.status === "approved" ? "approved" : "draft",
              headline: asset.headline,
              creativeDirection: asset.objective,
              caption: asset.caption,
              ctaLabel: asset.ctaLabel,
              linkedAssetId: asset.id,
            });
            setDestination("planner");
          }}
        />
      )}

      {/* DESTINATION 5: STATIC & PRINT STUDIO COMPOSER */}
      {destination === "studio" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT: CLEAN OS WORKBENCH INSPECTOR (6 cols) */}
          <div className="xl:col-span-6 workspace-os-glass overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2 bg-theme-card/25">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "brief", label: "Brief & Illustration" },
                    { id: "copy", label: "Copy & Contact Rule" },
                    { id: "variants", label: `Variants (${variants.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInspectorSection(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      inspectorSection === tab.id
                        ? "bg-[var(--accent-color)] text-white"
                        : "text-theme-muted hover:text-theme-main hover:bg-theme-card/40"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {editingAsset && (
                <span className="text-[11px] font-mono uppercase text-emerald-500 font-semibold">
                  {editingAsset.status.replace("_", " ")}
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {inspectorSection === "brief" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        Asset Title
                      </label>
                      <input
                        type="text"
                        value={title}
                        disabled={!canMutate}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        Pillar Category
                      </label>
                      <select
                        value={category}
                        disabled={!canMutate}
                        onChange={(e) => {
                          const nextId = e.target.value as BrandRoomCategoryId;
                          setCategory(nextId);
                          const meta = categories.find((c) => c.id === nextId);
                          if (meta) {
                            setObjective(meta.defaultObjective);
                            setTargetAudience(meta.defaultAudience);
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        Collection ({collections.length})
                      </label>
                      <select
                        value={collectionId}
                        disabled={!canMutate}
                        onChange={(e) => setCollectionId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      >
                        <option value="">Standalone Studio Visual</option>
                        {collections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        Scheduled Date
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        disabled={!canMutate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                      Editorial Vector Illustration ({illustrations.length})
                    </label>
                    <select
                      value={illustrationId}
                      disabled={!canMutate}
                      onChange={(e) => setIllustrationId(e.target.value as BrandRoomIllustrationId)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main font-medium"
                    >
                      {illustrations.map((il) => (
                        <option key={il.id} value={il.id}>
                          {il.label} — {il.subject}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        Topic Hook
                      </label>
                      <input
                        type="text"
                        value={topic}
                        disabled={!canMutate}
                        onChange={(e) => setTopic(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        Target Audience
                      </label>
                      <input
                        type="text"
                        value={targetAudience}
                        disabled={!canMutate}
                        onChange={(e) => setTargetAudience(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      />
                    </div>
                  </div>

                  {canMutate && (
                    <div className="pt-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleAiCompose()}
                          disabled={composing}
                          className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-opacity"
                        >
                          <Sparkles className={`w-3.5 h-3.5 ${composing ? "animate-spin" : ""}`} />
                          <span>{composing ? "Composing…" : "Generate Art Direction + Variants"}</span>
                        </button>
                        <span className="text-[11px] font-mono text-theme-muted">
                          Engine: <strong className="text-theme-main">{aiSource}</strong>
                        </span>
                      </div>
                      {similarityWarnings.length > 0 && (
                        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-500">
                          Matches &ldquo;{similarityWarnings[0].targetHeadline}&rdquo; (
                          {Math.round(similarityWarnings[0].similarityScore * 100)}% overlap). Consider tightening your hook.
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {inspectorSection === "copy" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        Eyebrow Tag
                      </label>
                      <input
                        type="text"
                        value={eyebrow}
                        disabled={!canMutate}
                        onChange={(e) => setEyebrow(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                        CTA Label
                      </label>
                      <input
                        type="text"
                        value={ctaLabel}
                        disabled={!canMutate}
                        onChange={(e) => setCtaLabel(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                      Display Headline
                    </label>
                    <input
                      type="text"
                      value={headline}
                      disabled={!canMutate}
                      onChange={(e) => setHeadline(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-semibold text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                      Subheadline
                    </label>
                    <textarea
                      rows={2}
                      value={subheadline}
                      disabled={!canMutate}
                      onChange={(e) => setSubheadline(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                      Contact &amp; Identity Placement
                    </label>
                    <select
                      value={contactTreatment}
                      disabled={!canMutate}
                      onChange={(e) => setContactTreatment(e.target.value as BrandRoomContactTreatmentId)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                    >
                      {contactTreatments.map((ct) => (
                        <option key={ct.id} value={ct.id}>
                          {ct.label} — {ct.description}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                        Caption &amp; Hashtags
                      </label>
                      <button
                        type="button"
                        onClick={() => void copyCaptionPack("caption-box", headline, caption, hashtagsText)}
                        className="text-[11px] font-semibold text-[var(--accent-color)] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === "caption-box" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>Copy Pack</span>
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={caption}
                      disabled={!canMutate}
                      onChange={(e) => setCaption(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
                      <input
                        type="text"
                        value={hashtagsText}
                        disabled={!canMutate}
                        onChange={(e) => setHashtagsText(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
                      />
                      <input
                        type="text"
                        value={altText}
                        disabled={!canMutate}
                        onChange={(e) => setAltText(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                      />
                    </div>
                  </div>
                </>
              )}

              {inspectorSection === "variants" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-theme-muted">
                      Preview and adapt cuts across channel aspect ratios cleanly.
                    </p>
                    {canMutate && editingAssetId && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={repurposing}
                          onClick={() => void handleRepurposeAsset("ig_story", false)}
                          className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] bg-theme-card/30 text-[11px] font-semibold text-theme-main flex items-center gap-1 cursor-pointer"
                        >
                          <Repeat className="w-3 h-3 text-[var(--accent-color)]" />
                          <span>Add Story Variant</span>
                        </button>
                        <button
                          type="button"
                          disabled={repurposing}
                          onClick={() => void handleRepurposeAsset("linkedin_post", true)}
                          className="px-2.5 py-1 rounded-lg border border-[var(--bento-border)] bg-theme-card/30 text-[11px] font-semibold text-theme-main flex items-center gap-1 cursor-pointer"
                        >
                          <Repeat className="w-3 h-3 text-emerald-500" />
                          <span>Clone LinkedIn Draft</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {variants.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-[var(--bento-border)] bg-theme-card/20 text-center space-y-2">
                      <p className="text-xs text-theme-muted">
                        Use &ldquo;Generate Art Direction + Variants&rdquo; in Brief &amp; Illustration to create multi-channel variants.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {variants.map((v) => {
                        const fMeta = formats.find((f) => f.id === v.formatId);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setFormatId(v.formatId);
                              setLayoutId(v.layoutId);
                              setHeadline(v.headline);
                              setSubheadline(v.subheadline);
                              setCtaLabel(v.ctaLabel);
                            }}
                            className={`p-3 rounded-xl border text-left cursor-pointer space-y-1 transition-colors ${
                              formatId === v.formatId
                                ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10"
                                : "border-[var(--bento-border)] bg-theme-card/25 hover:border-[var(--accent-color)]/50"
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-mono">
                              <span className="font-bold text-theme-main">{fMeta?.label || v.formatId}</span>
                              <span className="text-theme-muted">{fMeta?.aspectRatio}</span>
                            </div>
                            <div className="text-xs font-semibold text-theme-main line-clamp-1">{v.headline}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Layouts + Palettes */}
              <div className="pt-4 border-t border-[var(--bento-border)] space-y-3">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                  Composition Layouts ({layouts.length})
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {layouts.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      disabled={!canMutate}
                      onClick={() => setLayoutId(l.id)}
                      className={`p-2 rounded-xl border text-left cursor-pointer flex flex-col gap-1.5 transition-colors ${
                        layoutId === l.id
                          ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 text-theme-main"
                          : "border-[var(--bento-border)] bg-theme-card/20 text-theme-muted hover:text-theme-main"
                      }`}
                    >
                      <div className="text-[var(--accent-color)]">
                        <LayoutMiniGlyph layoutId={l.id} />
                      </div>
                      <div className="text-[11px] font-semibold leading-tight text-theme-main line-clamp-1">
                        {l.label}
                      </div>
                    </button>
                  ))}
                </div>

                <div>
                  <span className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1.5">
                    Color Token Systems ({palettes.length})
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {palettes.map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        disabled={!canMutate}
                        onClick={() => setPaletteId(pal.id)}
                        className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer transition-colors ${
                          paletteId === pal.id
                            ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10"
                            : "border-[var(--bento-border)] bg-theme-card/25 hover:border-[var(--accent-color)]/40"
                        }`}
                      >
                        <span className="w-4 h-4 rounded-sm shrink-0 border border-[var(--bento-border)]" style={{ backgroundColor: pal.background }} />
                        <span className="w-2 h-4 rounded-sm shrink-0" style={{ backgroundColor: pal.accent }} />
                        <span className="text-[11px] truncate text-theme-main font-medium">{pal.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {canMutate && (
                <div className="pt-4 border-t border-[var(--bento-border)] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveDraft()}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {saving ? "Saving…" : editingAssetId ? "Save Updates" : "Save Asset Draft"}
                  </button>
                  {editingAsset && editingAsset.status !== "approved" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(editingAsset.id, "approved")}
                      className="px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-xs font-semibold cursor-pointer"
                    >
                      Approve Asset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMotionDraftSeed({
                        title: `${title} (Motion)`,
                        eyebrow,
                        headline,
                        subheadline,
                        ctaLabel,
                        illustrationId,
                        paletteId,
                        kineticWords: [eyebrow.split(" ")[0] || "KEEDOHUB", "PRECISION", "LAUNCH"],
                      });
                      setDestination("motion");
                    }}
                    className="px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-theme-main text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors"
                  >
                    <Film className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                    <span>Animate in Motion</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: TRANSPARENT OS LIVE ARTBOARD STAGE (6 cols) */}
          <div className="xl:col-span-6 workspace-os-stage p-4 sm:p-5 space-y-4 xl:sticky xl:top-20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-theme-main flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-[var(--accent-color)]" />
                  <span>Live Artboard Stage</span>
                </h4>
                <p className="text-[11px] font-mono tabular-nums text-theme-muted">
                  {currentFormat.label} · {currentFormat.width}×{currentFormat.height}px
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                  showGuides
                    ? "border-[var(--accent-color)] bg-[var(--accent-color)]/15 text-theme-main"
                    : "border-[var(--bento-border)] text-theme-muted hover:text-theme-main"
                }`}
              >
                <Grid className="w-3 h-3" />
                <span>Guides</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {formats.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFormatId(f.id)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer transition-colors ${
                    formatId === f.id
                      ? "border-[var(--accent-color)] bg-[var(--accent-color)] text-white font-semibold"
                      : "border-[var(--bento-border)] bg-theme-card/30 text-theme-muted hover:text-theme-main"
                  }`}
                >
                  {f.label.replace(/\s*\(.*?\)/g, "")} ({f.aspectRatio})
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-[var(--bento-border)] bg-bento-grid p-4 sm:p-6 flex items-center justify-center overflow-hidden min-h-[340px]">
              <div
                className="w-full shadow-2xl rounded-lg overflow-hidden border border-[var(--bento-border)]"
                style={{
                  maxWidth:
                    currentFormat.aspectRatio === "9:16"
                      ? "260px"
                      : currentFormat.height > currentFormat.width
                      ? "330px"
                      : "460px",
                }}
              >
                <BrandRoomArtboard
                  spec={{
                    eyebrow,
                    headline,
                    subheadline,
                    bodyCopy,
                    ctaLabel,
                    layoutId,
                    illustrationId,
                    contactTreatment,
                    categoryLabel: currentCategoryMeta?.label,
                  }}
                  format={currentFormat}
                  palette={currentPalette}
                  brandKit={brandKit}
                  showGuides={showGuides}
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-theme-muted">
                  Export Production Asset
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShareTargetAsset(editingAsset);
                    setShareModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-opacity"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Open Share Kit</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { k: "png", label: "PNG", icon: FileImage },
                    { k: "jpeg", label: "JPEG", icon: Download },
                    { k: "svg", label: "SVG", icon: Layers },
                    { k: "pdf", label: "PDF", icon: FileText },
                    { k: "copy_pack", label: "Copy", icon: Copy },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.k}
                      type="button"
                      disabled={!!exportingFormat}
                      onClick={() => void handleExport(item.k)}
                      className="workspace-os-row px-2.5 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DESTINATION 6: OFFICIAL BRAND KIT & VERIFIED CONTACTS */}
      {destination === "brand-kit" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 workspace-os-glass p-5 space-y-4">
            <div>
              <h4 className="text-sm font-bold text-theme-main">Official KeedoHub Identity</h4>
              <p className="text-xs text-theme-muted mt-0.5">
                Verified vector mark and contact governance applied across all exports and motion cards.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <KeedohubBrandCard mode="dark" />
              <KeedohubBrandCard mode="light" />
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-theme-card/25 p-3.5 space-y-2 text-xs">
              <div className="font-bold text-theme-main">Verified Studio Contacts:</div>
              <div className="flex items-center gap-2 text-theme-muted">
                <Globe className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="font-mono text-theme-main">{brandKit.websiteUrl || "https://keedohub.com.ng"}</span>
              </div>
              <div className="flex items-center gap-2 text-theme-muted">
                <PhoneCall className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="font-mono text-theme-main tabular-nums">{brandKit.whatsappNumber}</span>
              </div>
              <div className="flex items-center gap-2 text-theme-muted">
                <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="text-theme-main">{brandKit.location}</span>
              </div>
              <div className="flex items-center gap-2 text-theme-muted">
                <Mail className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="font-mono text-theme-main">
                  {brandKit.officialEmail} ({brandKit.emailConfirmedByOwner ? "verified" : "gated"})
                </span>
              </div>
              <div className="pt-1 flex items-start gap-2 text-amber-500 text-[11px]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Official email stays withheld from public artwork exports until confirmed below.
                </span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveBrandKit}
            className="lg:col-span-7 workspace-os-glass p-5 space-y-4"
          >
            <div className="border-b border-[var(--bento-border)] pb-3">
              <h4 className="text-sm font-bold text-theme-main">Brand Kit &amp; Contact Settings</h4>
              <p className="text-xs text-theme-muted">
                Synchronizes across Studio Composer, Motion Creative footers, and PNG/SVG/PDF exports.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Brand Name
                </label>
                <input
                  type="text"
                  value={kitForm.brandName}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, brandName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={kitForm.location}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, location: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Tagline
              </label>
              <input
                type="text"
                value={kitForm.tagline}
                disabled={!canMutate}
                onChange={(e) => setKitForm({ ...kitForm, tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Official Email
                </label>
                <input
                  type="email"
                  value={kitForm.officialEmail}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, officialEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
                />
                <label className="flex items-start gap-2 mt-2 text-[11px] text-theme-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(kitForm.emailConfirmedByOwner)}
                    disabled={!canMutate}
                    onChange={(e) =>
                      setKitForm({ ...kitForm, emailConfirmedByOwner: e.target.checked })
                    }
                    className="mt-0.5 accent-[var(--accent-color)]"
                  />
                  <span>Display official email on exported creative assets</span>
                </label>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  WhatsApp / Phone
                </label>
                <input
                  type="text"
                  value={kitForm.whatsappNumber}
                  disabled={!canMutate}
                  onChange={(e) =>
                    setKitForm({ ...kitForm, whatsappNumber: e.target.value, phoneNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Website URL
                </label>
                <input
                  type="url"
                  value={kitForm.websiteUrl || ""}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, websiteUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Instagram Handle
                </label>
                <input
                  type="text"
                  value={kitForm.instagramHandle || ""}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, instagramHandle: e.target.value })}
                  placeholder="@keedohub (optional)"
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
                />
              </div>
            </div>
            {canMutate && (
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingKit}
                  className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-opacity"
                >
                  {savingKit ? "Saving…" : "Save Brand Kit"}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Share & Export Modal */}
      {(() => {
        const modalFormat = shareTargetAsset
          ? formats.find((f) => f.id === shareTargetAsset.formatId) || currentFormat
          : currentFormat;
        const modalPalette = shareTargetAsset
          ? palettes.find((p) => p.id === shareTargetAsset.paletteId) || currentPalette
          : currentPalette;
        const modalCategory = shareTargetAsset
          ? categories.find((c) => c.id === shareTargetAsset.category)
          : currentCategoryMeta;
        const modalAssetId = shareTargetAsset ? shareTargetAsset.id : editingAssetId;

        return (
          <BrandRoomShareModal
            isOpen={shareModalOpen}
            onClose={() => {
              setShareModalOpen(false);
              setShareTargetAsset(null);
            }}
            assetId={modalAssetId}
            title={shareTargetAsset ? shareTargetAsset.title : title}
            spec={
              shareTargetAsset
                ? {
                    eyebrow: shareTargetAsset.eyebrow,
                    headline: shareTargetAsset.headline,
                    subheadline: shareTargetAsset.subheadline,
                    bodyCopy: shareTargetAsset.bodyCopy,
                    ctaLabel: shareTargetAsset.ctaLabel,
                    layoutId: shareTargetAsset.layoutId,
                    illustrationId: shareTargetAsset.illustrationId,
                    contactTreatment: shareTargetAsset.contactTreatment,
                    categoryLabel: modalCategory?.label,
                  }
                : {
                    eyebrow,
                    headline,
                    subheadline,
                    bodyCopy,
                    ctaLabel,
                    layoutId,
                    illustrationId,
                    contactTreatment,
                    categoryLabel: modalCategory?.label,
                  }
            }
            format={modalFormat}
            palette={modalPalette}
            brandKit={brandKit}
            caption={shareTargetAsset ? shareTargetAsset.caption : caption}
            hashtags={
              shareTargetAsset
                ? shareTargetAsset.hashtags || ["#KeedoHub"]
                : hashtagsText.split(",").map((s) => s.trim()).filter(Boolean)
            }
            altText={shareTargetAsset ? shareTargetAsset.altText : altText}
            canMutate={canMutate}
            onRecordExport={
              modalAssetId && canMutate
                ? async (kind) => {
                    const res = await api.admin.brandRoom.recordExport(modalAssetId, {
                      format: kind,
                      width: modalFormat.width,
                      height: modalFormat.height,
                    });
                    setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
                  }
                : undefined
            }
            onRecordPublication={
              modalAssetId && canMutate
                ? async (payload) => {
                    const res = await api.admin.brandRoom.recordPublication(modalAssetId, payload);
                    setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
                    onRefreshStats?.();
                  }
                : undefined
            }
          />
        );
      })()}
    </div>
  );
};
