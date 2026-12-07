import React, { useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Download,
  FileImage,
  FileText,
  Layers,
  CheckCircle2,
  Clock,
  Archive,
  Send,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  FolderPlus,
  ShieldAlert,
  ExternalLink,
  Eye,
  Grid,
  Wand2,
  FolderKanban,
  ArrowLeft,
  LayoutGrid,
  ChevronRight,
  Calendar,
  Lightbulb,
  Palette,
  PhoneCall,
  Mail,
  MapPin,
  Globe,
  AlertCircle,
  Share2,
  Bookmark,
  Star,
  Repeat,
  Activity,
} from "lucide-react";
import { api } from "../../services/api";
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
  BrandRoomFormatId,
  BrandRoomFormatMeta,
  BrandRoomIdeaRecord,
  BrandRoomIdeaStatus,
  BrandRoomIllustrationId,
  BrandRoomIllustrationMeta,
  BrandRoomLayoutId,
  BrandRoomLayoutMeta,
  BrandRoomMemoryDiagnostics,
  BrandRoomPaletteMeta,
  BrandRoomSeriesMeta,
  BrandRoomSimilarityWarning,
  GenerationStatusInfo,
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

interface BrandRoomTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

type StudioSubView =
  | "collections"
  | "library"
  | "ideas"
  | "studio"
  | "calendar"
  | "brand-kit";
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
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="3" y="3" width="30" height="10" rx="1.5" fill="currentColor" opacity="0.28" />
          <circle cx="18" cy="8" r="3" fill="currentColor" opacity="0.85" />
          <rect x="3" y="16" width="22" height="2.5" fill="#ffffff" opacity="0.9" />
          <rect x="3" y="20" width="14" height="2" fill="#9ca3af" opacity="0.7" />
        </svg>
      );
    case "split_showcase":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="20" y="0" width="16" height="26" fill="currentColor" opacity="0.22" />
          <line x1="20" y1="0" x2="20" y2="26" stroke="currentColor" strokeWidth="1.5" />
          <rect x="3" y="7" width="13" height="3" fill="#ffffff" opacity="0.9" />
          <circle cx="28" cy="13" r="5" fill="currentColor" opacity="0.6" />
        </svg>
      );
    case "brutalist_typo":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="3" y="4" width="30" height="2" fill="#ffffff" />
          <rect x="3" y="9" width="20" height="4" fill="#ffffff" opacity="0.95" />
          <rect x="3" y="15" width="16" height="4" fill="currentColor" opacity="0.85" />
          <rect x="23" y="8" width="10" height="10" rx="1" fill="currentColor" opacity="0.3" />
        </svg>
      );
    case "diagram_explainer":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="4" y="4" width="9" height="7" rx="1" fill="currentColor" opacity="0.45" />
          <rect x="23" y="4" width="9" height="7" rx="1" fill="currentColor" opacity="0.7" />
          <line x1="13" y1="7.5" x2="23" y2="7.5" stroke="#ffffff" strokeWidth="1" />
          <rect x="4" y="16" width="24" height="3" fill="#ffffff" opacity="0.9" />
          <rect x="4" y="21" width="16" height="2" fill="#9ca3af" opacity="0.6" />
        </svg>
      );
    case "collage_poster":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="5" y="4" width="26" height="10" rx="1.5" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="0.8" />
          <rect x="13" y="2" width="10" height="3" fill="currentColor" />
          <rect x="5" y="17" width="18" height="3" fill="#ffffff" opacity="0.9" />
          <rect x="5" y="21" width="12" height="2" fill="#9ca3af" opacity="0.7" />
        </svg>
      );
    case "kinetic_poster":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <polygon points="16,0 36,0 36,20 8,26" fill="currentColor" opacity="0.22" />
          <line x1="0" y1="22" x2="36" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <rect x="4" y="6" width="14" height="3" fill="#ffffff" opacity="0.9" />
          <rect x="4" y="11" width="10" height="2" fill="#9ca3af" opacity="0.7" />
        </svg>
      );
    case "monolith_quote":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="3" y="3" width="30" height="20" fill="none" stroke="#9ca3af" strokeWidth="0.8" opacity="0.6" />
          <circle cx="18" cy="8" r="3" fill="currentColor" opacity="0.5" />
          <rect x="9" y="14" width="18" height="3" fill="#ffffff" opacity="0.9" />
        </svg>
      );
    case "product_release_grid":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="4" y="5" width="16" height="3" fill="#ffffff" opacity="0.9" />
          <rect x="3" y="18" width="9" height="5" rx="1" fill="currentColor" opacity="0.4" />
          <rect x="13.5" y="18" width="9" height="5" rx="1" fill="currentColor" opacity="0.4" />
          <rect x="24" y="18" width="9" height="5" rx="1" fill="currentColor" opacity="0.4" />
        </svg>
      );
    case "cinematic_banner":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <rect x="0" y="0" width="36" height="4" fill="#000000" />
          <rect x="0" y="22" width="36" height="4" fill="#000000" />
          <line x1="0" y1="4" x2="36" y2="4" stroke="currentColor" strokeWidth="0.8" />
          <line x1="0" y1="22" x2="36" y2="22" stroke="currentColor" strokeWidth="0.8" />
          <rect x="4" y="14" width="18" height="3" fill="#ffffff" opacity="0.9" />
        </svg>
      );
    case "manifesto_column":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <line x1="6" y1="4" x2="6" y2="22" stroke="currentColor" strokeWidth="1.5" />
          <rect x="9" y="6" width="11" height="2.5" fill="#ffffff" opacity="0.9" />
          <rect x="9" y="11" width="10" height="2" fill="#9ca3af" opacity="0.7" />
          <rect x="22" y="5" width="11" height="16" rx="1" fill="currentColor" opacity="0.25" />
        </svg>
      );
    case "spotlight_metric":
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <circle cx="18" cy="8" r="3.5" fill="currentColor" opacity="0.6" />
          <rect x="9" y="14" width="18" height="3" fill="#ffffff" opacity="0.9" />
          <rect x="11" y="19" width="14" height="3.5" rx="1" fill="currentColor" />
        </svg>
      );
    default: // swiss_editorial
      return (
        <svg viewBox="0 0 36 26" className="w-8 h-6 shrink-0 rounded border border-theme-main bg-black/50">
          <line x1="4" y1="5" x2="32" y2="5" stroke="#9ca3af" strokeWidth="0.7" opacity="0.5" />
          <rect x="22" y="7" width="10" height="9" rx="1" fill="currentColor" opacity="0.3" />
          <rect x="4" y="8" width="15" height="3" fill="#ffffff" opacity="0.9" />
          <rect x="4" y="13" width="14" height="2" fill="#9ca3af" opacity="0.7" />
          <rect x="4" y="19" width="11" height="3.5" rx="1" fill="currentColor" />
        </svg>
      );
  }
}

export const BrandRoomTab: React.FC<BrandRoomTabProps> = ({
  currentUserRole,
  onRefreshStats,
}) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [subView, setSubView] = useState<StudioSubView>("collections");
  const [inspectorSection, setInspectorSection] = useState<InspectorSection>("brief");

  // Catalog metadata
  const [categories, setCategories] = useState<BrandRoomCategoryMeta[]>([]);
  const [formats, setFormats] = useState<BrandRoomFormatMeta[]>([]);
  const [layouts, setLayouts] = useState<BrandRoomLayoutMeta[]>([]);
  const [illustrations, setIllustrations] = useState<BrandRoomIllustrationMeta[]>([]);
  const [contactTreatments, setContactTreatments] = useState<BrandRoomContactTreatmentMeta[]>([]);
  const [seriesList, setSeriesList] = useState<BrandRoomSeriesMeta[]>([]);
  const [palettes, setPalettes] = useState<BrandRoomPaletteMeta[]>([]);
  const [brandKit, setBrandKit] = useState<BrandRoomBrandKit>(FALLBACK_KIT);

  const [collections, setCollections] = useState<BrandRoomCollection[]>([]);
  const [assets, setAssets] = useState<BrandRoomAsset[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<BrandRoomIdeaRecord[]>([]);
  const [generationStatus, setGenerationStatus] = useState<GenerationStatusInfo | null>(null);
  const [memoryDiagnostics, setMemoryDiagnostics] = useState<BrandRoomMemoryDiagnostics | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingKit, setSavingKit] = useState(false);
  const [composing, setComposing] = useState(false);
  const [repurposing, setRepurposing] = useState(false);
  const [generatingIdeas, setGeneratingIdeas] = useState(false);
  const [savingIdeaId, setSavingIdeaId] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(
    null
  );

  // Share & Export Modal State
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareTargetAsset, setShareTargetAsset] = useState<BrandRoomAsset | null>(null);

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
  const [illustrationId, setIllustrationId] = useState<BrandRoomIllustrationId>(
    "membership_ecosystem"
  );
  const [contactTreatment, setContactTreatment] =
    useState<BrandRoomContactTreatmentId>("cta_footer");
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

  // Library Filters
  const [filterCollectionId, setFilterCollectionId] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterIllustration, setFilterIllustration] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterFormatId, setFilterFormatId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Idea Engine State
  type GeneratedIdeaItem = BrandRoomContentIdea & {
    pillar?: string;
    problemSolved?: string;
    culturalContext?: string;
    similarityScore?: number;
    similarityWarnings?: BrandRoomSimilarityWarning[];
    source?: string;
  };
  const [ideas, setIdeas] = useState<GeneratedIdeaItem[]>([]);
  const [ideaMode, setIdeaMode] = useState<"combinatorial" | "curated_library">("combinatorial");
  const [ideaSeedOffset, setIdeaSeedOffset] = useState<number>(0);
  const [ideaCategory, setIdeaCategory] = useState<BrandRoomCategoryId | "">("");
  const [ideaSeriesId, setIdeaSeriesId] = useState<string>("");
  const [ideaAudience, setIdeaAudience] = useState<string>("All Audiences");
  const [ideaFormatId, setIdeaFormatId] = useState<BrandRoomFormatId | "">("");
  const [savedIdeaFilterStatus, setSavedIdeaFilterStatus] = useState<string>("all");
  const [savedIdeaOnlyFavorites, setSavedIdeaOnlyFavorites] = useState<boolean>(false);

  // Quick Collection Creator
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [newCollectionChannel, setNewCollectionChannel] = useState("Instagram, X & LinkedIn");
  const [newCollectionCategory, setNewCollectionCategory] =
    useState<BrandRoomCategoryId>("platform_awareness");
  const [newCollectionDesc, setNewCollectionDesc] = useState("");

  // Manual Publication Logger State
  const [pubAssetId, setPubAssetId] = useState<string>("");
  const [pubPlatform, setPubPlatform] = useState<string>("Instagram");
  const [pubStatus, setPubStatus] = useState<"scheduled_manual" | "published_manual">(
    "published_manual"
  );
  const [pubScheduledFor, setPubScheduledFor] = useState<string>("");
  const [pubUrl, setPubUrl] = useState<string>("");
  const [pubNotes, setPubNotes] = useState<string>("");

  // Brand Kit Editor Draft
  const [kitForm, setKitForm] = useState<BrandRoomBrandKit>(FALLBACK_KIT);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [metaRes, colRes, assetRes, kitRes, savedRes] = await Promise.all([
        api.admin.brandRoom.getMeta(),
        api.admin.brandRoom.listCollections(),
        api.admin.brandRoom.listAssets(),
        api.admin.brandRoom.getBrandKit(),
        api.admin.brandRoom.listSavedIdeas(),
      ]);
      setCategories(metaRes.categories || []);
      setFormats(metaRes.formats || []);
      setLayouts(metaRes.layouts || []);
      setIllustrations(metaRes.illustrations || []);
      setContactTreatments(metaRes.contactTreatments || []);
      setSeriesList(metaRes.series || []);
      setPalettes(metaRes.palettes || []);
      setGenerationStatus(metaRes.generationStatus || null);
      setMemoryDiagnostics(savedRes.memoryDiagnostics || metaRes.memoryDiagnostics || null);
      const resolvedKit = kitRes.brandKit || metaRes.brandKit || FALLBACK_KIT;
      setBrandKit(resolvedKit);
      setKitForm(resolvedKit);
      setCollections(colRes.collections || []);
      setAssets(assetRes.assets || []);
      setSavedIdeas(savedRes.ideas || []);
      if (assetRes.assets?.length && !pubAssetId) {
        setPubAssetId(assetRes.assets[0].id);
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load Brand Room data." });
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

  const activeCollectionFilter = useMemo(
    () => collections.find((c) => c.id === filterCollectionId) || null,
    [collections, filterCollectionId]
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
    setSubView("studio");
    setNotice({ type: "info", text: `Opened "${asset.title}" in Studio Canvas.` });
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
    setSubView("studio");
    setNotice({
      type: "success",
      text: `Loaded "${idea.title}" into Studio Canvas. Customize and save whenever ready.`,
    });
  };

  const resetStudioNew = (targetSeriesId?: string, defaultCat?: BrandRoomCategoryId) => {
    setEditingAssetId(null);
    setTitle("New KeedoHub Campaign Visual");
    if (targetSeriesId !== undefined) setCollectionId(targetSeriesId);
    if (defaultCat) setCategory(defaultCat);
    setSimilarityWarnings([]);
    setAiSource("manual");
    setVariants([]);
    setInspectorSection("brief");
    setSubView("studio");
    setNotice({ type: "info", text: "Started a fresh Studio composition." });
  };

  const handleGenerateIdeas = async (
    overrideCategory?: BrandRoomCategoryId | "",
    overrideMode?: "combinatorial" | "curated_library",
    bumpSeed = false
  ) => {
    setGeneratingIdeas(true);
    setNotice(null);
    const activeCat = overrideCategory !== undefined ? overrideCategory : ideaCategory;
    const activeMode = overrideMode || ideaMode;
    const nextSeed = bumpSeed ? ideaSeedOffset + 1 : ideaSeedOffset;
    if (bumpSeed) setIdeaSeedOffset(nextSeed);
    try {
      const selectedSeriesName = seriesList.find((s) => s.id === ideaSeriesId)?.name;
      const res = await api.admin.brandRoom.generateIdeas({
        category: activeCat || undefined,
        seriesTitle: selectedSeriesName || undefined,
        targetAudience: ideaAudience || undefined,
        formatId: ideaFormatId || undefined,
        count: 6,
        mode: activeMode,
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
    setNotice(null);
    try {
      const res = await api.admin.brandRoom.saveIdea({
        ...idea,
        status: "idea",
      });
      setSavedIdeas((prev) => [res.idea, ...prev]);
      const refreshed = await api.admin.brandRoom.listSavedIdeas();
      if (refreshed.memoryDiagnostics) setMemoryDiagnostics(refreshed.memoryDiagnostics);
      setNotice({ type: "success", text: `Saved "${res.idea.title}" to Saved Idea Bank.` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save idea to bank." });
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
      setNotice({ type: "info", text: "Removed idea from Saved Idea Bank." });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to remove saved idea." });
    }
  };

  useEffect(() => {
    if (subView === "ideas" && ideas.length === 0 && !generatingIdeas) {
      void handleGenerateIdeas();
    }
  }, [subView]);

  const handleAiCompose = async () => {
    if (!canMutate) return;
    setComposing(true);
    setNotice(null);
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
        text: `Generated art direction & channel variants via ${
          res.source === "gemini" ? "Gemini AI" : "KeedoHub Editorial Engine"
        }.`,
      });
    } catch (err: any) {
      setNotice({
        type: "error",
        text: err?.message || "Failed to generate creative composition.",
      });
    } finally {
      setComposing(false);
    }
  };

  const handleRepurposeAsset = async (
    targetFormatId: BrandRoomFormatId,
    createSeparateAsset = false
  ) => {
    if (!canMutate || !editingAssetId) return;
    setRepurposing(true);
    setNotice(null);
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
          ? `Repurposed & cloned into standalone ${targetFormatId} draft "${res.clonedAsset.title}".`
          : `Added ${targetFormatId} variant and switched live stage preview.`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Format repurpose failed." });
    } finally {
      setRepurposing(false);
    }
  };

  const buildPayload = () => {
    const hashtags = hashtagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return {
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
  };

  const handleSaveDraft = async () => {
    if (!canMutate) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload = buildPayload();
      if (editingAssetId) {
        const res = await api.admin.brandRoom.updateAsset(editingAssetId, payload);
        setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
        setNotice({ type: "success", text: `Saved updates to "${res.asset.title}".` });
      } else {
        const res = await api.admin.brandRoom.createAsset(payload);
        setAssets((prev) => [res.asset, ...prev]);
        setEditingAssetId(res.asset.id);
        setPubAssetId(res.asset.id);
        setNotice({ type: "success", text: `Saved "${res.asset.title}" to Brand Room library.` });
      }
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save Brand Room asset." });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSaveIdea = async (idea: BrandRoomContentIdea) => {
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
        ctaLabel: "Explore KeedoHub",
        caption: idea.caption,
        hashtags: idea.hashtags,
        altText: `${idea.title} artwork`,
        seriesTitle: idea.seriesTitle,
        suggestedTiming: idea.suggestedTiming,
        aiAssisted: true,
        aiSource: "editorial_engine",
      });
      setAssets((prev) => [res.asset, ...prev]);
      setNotice({ type: "success", text: `Saved "${res.asset.title}" as a draft in Asset Library.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save idea to library." });
    }
  };

  const handleStatusChange = async (assetId: string, nextStatus: BrandRoomAssetStatus) => {
    if (!canMutate) return;
    setNotice(null);
    try {
      const res = await api.admin.brandRoom.updateStatus(assetId, nextStatus);
      setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
      setNotice({
        type: "success",
        text: `Asset status updated to ${nextStatus.replace("_", " ")}.`,
      });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Status transition failed." });
    }
  };

  const handleAssignScheduledDate = async (assetId: string, nextDate: string) => {
    if (!canMutate) return;
    try {
      const res = await api.admin.brandRoom.updateAsset(assetId, {
        scheduledDate: nextDate || undefined,
      });
      setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
      setNotice({
        type: "success",
        text: nextDate ? `Scheduled "${res.asset.title}" for ${nextDate}.` : `Cleared date on "${res.asset.title}".`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Schedule update failed." });
    }
  };

  const handleDeleteAsset = async (asset: BrandRoomAsset) => {
    if (!canMutate) return;
    try {
      await api.admin.brandRoom.deleteAsset(asset.id);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      if (editingAssetId === asset.id) setEditingAssetId(null);
      setNotice({ type: "info", text: `Removed "${asset.title}" from Brand Room.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Delete failed." });
    }
  };

  const handleDuplicateAsset = async (asset: BrandRoomAsset) => {
    if (!canMutate) return;
    setNotice(null);
    try {
      const res = await api.admin.brandRoom.createAsset({
        title: `${asset.title} (Copy)`,
        collectionId: asset.collectionId,
        category: asset.category,
        objective: asset.objective,
        targetAudience: asset.targetAudience,
        topic: asset.topic,
        keyMessage: asset.keyMessage,
        formatId: asset.formatId,
        layoutId: asset.layoutId,
        illustrationId: asset.illustrationId,
        contactTreatment: asset.contactTreatment,
        paletteId: asset.paletteId,
        eyebrow: asset.eyebrow,
        headline: asset.headline,
        subheadline: asset.subheadline,
        bodyCopy: asset.bodyCopy,
        ctaLabel: asset.ctaLabel,
        caption: asset.caption,
        hashtags: asset.hashtags,
        altText: asset.altText,
        seriesTitle: asset.seriesTitle,
        suggestedTiming: asset.suggestedTiming,
        aiAssisted: asset.aiAssisted,
        aiSource: asset.aiSource,
        variants: asset.variants,
      });
      setAssets((prev) => [res.asset, ...prev]);
      loadAssetIntoStudio(res.asset);
      setNotice({
        type: "success",
        text: `Duplicated "${asset.title}" as a fresh draft in Studio.`,
      });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Duplicate failed." });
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
    setNotice({ type: "success", text: "Copied caption & hashtags to clipboard." });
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
      const targetCaption = assetOverride ? assetOverride.caption : caption;
      const targetHashtags = assetOverride
        ? (assetOverride.hashtags || []).join(", ")
        : hashtagsText;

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
          targetCaption,
          targetHashtags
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
        setNotice({
          type: "success",
          text: `Exported ${kind.toUpperCase()} (${targetFmt.width}×${targetFmt.height}px) with Official KH mark & vector artwork.`,
        });
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || `Export (${kind}) failed.` });
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSaveBrandKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setSavingKit(true);
    setNotice(null);
    try {
      const res = await api.admin.brandRoom.updateBrandKit(kitForm);
      setBrandKit(res.brandKit);
      setKitForm(res.brandKit);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("keedohub:brand-kit-updated"));
      }
      setNotice({
        type: "success",
        text: "Saved official KeedoHub Brand Kit & verified contacts across all Brand Room artboards.",
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save Brand Kit settings." });
    } finally {
      setSavingKit(false);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !newCollectionName.trim()) return;
    try {
      const res = await api.admin.brandRoom.createCollection({
        name: newCollectionName.trim(),
        category: newCollectionCategory,
        description: newCollectionDesc.trim() || undefined,
        targetChannel: newCollectionChannel.trim() || undefined,
      });
      setCollections((prev) => [res.collection, ...prev]);
      setCollectionId(res.collection.id);
      setNewCollectionName("");
      setNewCollectionDesc("");
      setShowCollectionModal(false);
      setNotice({ type: "success", text: `Campaign series "${res.collection.name}" created.` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to create collection." });
    }
  };

  const handleRecordPublication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !pubAssetId) return;
    try {
      const res = await api.admin.brandRoom.recordPublication(pubAssetId, {
        platform: pubPlatform,
        status: pubStatus,
        scheduledFor: pubScheduledFor || undefined,
        publishedUrl: pubUrl || undefined,
        notes: pubNotes || undefined,
      });
      setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
      setPubUrl("");
      setPubNotes("");
      setNotice({ type: "success", text: `Logged distribution entry for ${pubPlatform}.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to record distribution log." });
    }
  };

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (filterCollectionId !== "all" && a.collectionId !== filterCollectionId) return false;
      if (filterCategory !== "all" && a.category !== filterCategory) return false;
      if (filterIllustration !== "all" && a.illustrationId !== filterIllustration) return false;
      if (filterStatus !== "all" && a.status !== filterStatus) return false;
      if (filterFormatId !== "all" && a.formatId !== filterFormatId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${a.title} ${a.headline} ${a.topic} ${a.seriesTitle || ""} ${a.targetAudience}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    assets,
    filterCollectionId,
    filterCategory,
    filterIllustration,
    filterStatus,
    filterFormatId,
    searchQuery,
  ]);

  const scheduledAssets = useMemo(() => {
    return [...assets]
      .filter((a) => Boolean(a.scheduledDate))
      .sort((a, b) => String(a.scheduledDate).localeCompare(String(b.scheduledDate)));
  }, [assets]);

  const unscheduledAssets = useMemo(() => {
    return assets.filter((a) => !a.scheduledDate);
  }, [assets]);

  const approvedCount = assets.filter((a) => a.status === "approved").length;
  const pubLogsCount = assets.reduce((acc, a) => acc + (a.publicationLog?.length || 0), 0);

  if (loading && categories.length === 0) {
    return (
      <div className="flex items-center justify-center py-20 text-theme-muted gap-2 text-xs">
        <RefreshCw className="w-4 h-4 animate-spin text-theme-accent" />
        <span>Loading KeedoHub Marketing Studio…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Studio Command Strip */}
      <div className="rounded-xl border border-theme-main bg-theme-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-theme-muted">
            <span className="text-red-500 font-bold uppercase tracking-wider">
              KeedoHub Internal Studio
            </span>
            <span>·</span>
            <span>Own Brand Marketing Engine</span>
            <span>·</span>
            <span>{brandKit.location || "Lagos, Nigeria"}</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold tracking-tight text-theme-main">
            Brand Room — Creative Content &amp; Campaign Studio
          </h3>
          {!canMutate && (
            <p className="text-xs text-amber-400 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Support role active: read-only gallery &amp; export access.</span>
            </p>
          )}
        </div>

        {/* Responsive Tabular Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-theme-main rounded-xl overflow-hidden border border-theme-main shrink-0">
          <div className="bg-theme-card px-3.5 py-2 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-theme-main">
              {collections.length}
            </div>
            <div className="text-[10px] text-theme-muted uppercase tracking-wider">Collections</div>
          </div>
          <div className="bg-theme-card px-3.5 py-2 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-theme-main">
              {assets.length}
            </div>
            <div className="text-[10px] text-theme-muted uppercase tracking-wider">Assets</div>
          </div>
          <div className="bg-theme-card px-3.5 py-2 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-emerald-400">
              {approvedCount}
            </div>
            <div className="text-[10px] text-theme-muted uppercase tracking-wider">Approved</div>
          </div>
          <div className="bg-theme-card px-3.5 py-2 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-sky-400">
              {scheduledAssets.length}
            </div>
            <div className="text-[10px] text-theme-muted uppercase tracking-wider">Scheduled</div>
          </div>
        </div>
      </div>

      {/* Studio Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-theme-main bg-theme-card">
          <button
            type="button"
            onClick={() => setSubView("collections")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subView === "collections"
                ? "bg-theme-accent text-white"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Collections ({collections.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("library")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subView === "library"
                ? "bg-theme-accent text-white"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Library ({assets.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("ideas")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subView === "ideas"
                ? "bg-theme-accent text-white"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Idea Engine ({savedIdeas.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("studio")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subView === "studio"
                ? "bg-theme-accent text-white"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Studio Canvas</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("calendar")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subView === "calendar"
                ? "bg-theme-accent text-white"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Calendar &amp; Posts ({scheduledAssets.length + pubLogsCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("brand-kit")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subView === "brand-kit"
                ? "bg-theme-accent text-white"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Brand Kit &amp; Contacts</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {canMutate && (
            <>
              <button
                type="button"
                onClick={() => setShowCollectionModal((v) => !v)}
                className="px-3 py-1.5 rounded-xl border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>New Collection</span>
              </button>
              <button
                type="button"
                onClick={() => resetStudioNew()}
                className="px-3 py-1.5 rounded-xl bg-theme-accent hover:opacity-95 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Visual</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-2.5 py-1.5 rounded-xl border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5 cursor-pointer"
            title="Reload studio"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Inline New Collection Drawer */}
      {showCollectionModal && canMutate && (
        <form
          onSubmit={handleCreateCollection}
          className="rounded-xl border border-theme-main bg-theme-card p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-3">
            <label className="block text-[10px] font-semibold text-theme-muted uppercase tracking-wider mb-1">
              Collection Name
            </label>
            <input
              type="text"
              required
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="e.g. Q1 Growth Drops"
              className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[10px] font-semibold text-theme-muted uppercase tracking-wider mb-1">
              Marketing Pillar
            </label>
            <select
              value={newCollectionCategory}
              onChange={(e) => setNewCollectionCategory(e.target.value as BrandRoomCategoryId)}
              className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-semibold text-theme-muted uppercase tracking-wider mb-1">
              Target Channels
            </label>
            <input
              type="text"
              value={newCollectionChannel}
              onChange={(e) => setNewCollectionChannel(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-semibold text-theme-muted uppercase tracking-wider mb-1">
              Description
            </label>
            <input
              type="text"
              value={newCollectionDesc}
              onChange={(e) => setNewCollectionDesc(e.target.value)}
              placeholder="Series focus..."
              className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            />
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button
              type="submit"
              className="flex-1 px-3 py-2 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowCollectionModal(false)}
              className="px-2.5 py-2 rounded-lg border border-theme-main text-xs text-theme-muted hover:text-theme-main cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === "error"
              ? "bg-rose-950/30 border-rose-500/40 text-rose-200"
              : notice.type === "success"
              ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
              : "bg-sky-950/30 border-sky-500/40 text-sky-200"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW 1: 16 RICH CAMPAIGN COLLECTIONS */}
      {subView === "collections" && (
        <div className="space-y-4">
          {collections.length === 0 ? (
            <div className="rounded-xl border border-theme-main bg-theme-card p-10 text-center space-y-3">
              <FolderKanban className="w-8 h-8 mx-auto text-theme-muted" />
              <div className="text-sm font-semibold text-theme-main">No Brand Room collections yet</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {collections.map((col) => {
                const colAssets = assets.filter((a) => a.collectionId === col.id);
                const colApproved = colAssets.filter((a) => a.status === "approved").length;
                const colCat = categories.find((c) => c.id === col.category);
                const previewAssets = colAssets.slice(0, 2);

                return (
                  <div
                    key={col.id}
                    className="rounded-xl border border-theme-main bg-theme-card overflow-hidden flex flex-col justify-between hover:border-theme-accent/50 transition-colors"
                  >
                    {/* Visual Montage Strip */}
                    <div
                      onClick={() => {
                        setFilterCollectionId(col.id);
                        setSubView("library");
                      }}
                      className="p-3 bg-black/55 border-b border-theme-main h-36 flex items-center justify-center gap-2 overflow-hidden cursor-pointer group"
                    >
                      {previewAssets.length === 0 ? (
                        <div className="text-[11px] font-mono text-zinc-500">
                          Ready for visuals
                        </div>
                      ) : (
                        previewAssets.map((asset) => {
                          const pal =
                            palettes.find((p) => p.id === asset.paletteId) || currentPalette;
                          const fmt = formats.find((f) => f.id === asset.formatId) || currentFormat;
                          return (
                            <div
                              key={asset.id}
                              className="w-24 max-h-28 rounded overflow-hidden border border-white/10 shadow-md shrink-0 group-hover:scale-[1.03] transition-transform"
                            >
                              <BrandRoomArtboard
                                spec={{
                                  eyebrow: asset.eyebrow,
                                  headline: asset.headline,
                                  subheadline: asset.subheadline,
                                  bodyCopy: asset.bodyCopy,
                                  ctaLabel: asset.ctaLabel,
                                  layoutId: asset.layoutId,
                                  illustrationId: asset.illustrationId,
                                  contactTreatment: asset.contactTreatment,
                                  categoryLabel: colCat?.label,
                                }}
                                format={fmt}
                                palette={pal}
                                brandKit={brandKit}
                              />
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono text-theme-muted flex items-center justify-between gap-2">
                          <span className="truncate">{colCat?.label || col.category}</span>
                          <span className="shrink-0 tabular-nums text-theme-main font-semibold">
                            {colAssets.length} assets
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-theme-main leading-snug">{col.name}</h4>
                        <p className="text-xs text-theme-muted line-clamp-2 leading-relaxed">
                          {col.description || "Curated KeedoHub campaign series."}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-theme-main flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFilterCollectionId(col.id);
                            setSubView("library");
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center gap-1 cursor-pointer"
                        >
                          <span>Open ({colApproved} ready)</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        {canMutate && (
                          <button
                            type="button"
                            onClick={() => resetStudioNew(col.id, col.category)}
                            className="px-2 py-1.5 rounded-lg border border-theme-main hover:border-theme-accent/60 text-xs font-medium text-theme-muted hover:text-theme-main cursor-pointer flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: ILLUSTRATED ASSET LIBRARY */}
      {subView === "library" && (
        <div className="space-y-4">
          {activeCollectionFilter && (
            <div className="rounded-xl border border-theme-main bg-theme-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setFilterCollectionId("all");
                    setSubView("collections");
                  }}
                  className="text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Collections</span>
                </button>
                <span className="text-theme-muted">/</span>
                <span className="text-xs font-bold text-theme-main truncate">
                  {activeCollectionFilter.name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterCollectionId("all")}
                  className="text-xs text-theme-accent hover:underline cursor-pointer"
                >
                  Show All Assets
                </button>
                {canMutate && (
                  <button
                    type="button"
                    onClick={() =>
                      resetStudioNew(activeCollectionFilter.id, activeCollectionFilter.category)
                    }
                    className="px-2.5 py-1 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Visual</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-theme-main bg-theme-card p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, headlines, series..."
              className="md:col-span-3 px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            <select
              value={filterCollectionId}
              onChange={(e) => setFilterCollectionId(e.target.value)}
              className="md:col-span-3 px-2.5 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              <option value="all">All Collections ({collections.length})</option>
              {collections.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>
            <select
              value={filterIllustration}
              onChange={(e) => setFilterIllustration(e.target.value)}
              className="md:col-span-2 px-2.5 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              <option value="all">All Illustrations</option>
              {illustrations.map((il) => (
                <option key={il.id} value={il.id}>
                  {il.label}
                </option>
              ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="md:col-span-2 px-2.5 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              <option value="all">All Pillars</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={filterFormatId}
              onChange={(e) => setFilterFormatId(e.target.value)}
              className="md:col-span-1 px-2 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              <option value="all">Format</option>
              {formats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.aspectRatio} ({f.channel})
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="md:col-span-1 px-2 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
            >
              <option value="all">Status</option>
              <option value="draft">Draft</option>
              <option value="in_review">Review</option>
              <option value="approved">Approved</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          {filteredAssets.length === 0 ? (
            <div className="rounded-xl border border-theme-main bg-theme-card p-10 text-center space-y-2">
              <Layers className="w-7 h-7 mx-auto text-theme-muted" />
              <div className="text-sm font-semibold text-theme-main">
                No Brand Room assets match your filters
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAssets.map((asset) => {
                const catMeta = categories.find((c) => c.id === asset.category);
                const pal = palettes.find((p) => p.id === asset.paletteId) || currentPalette;
                const fmt = formats.find((f) => f.id === asset.formatId) || currentFormat;
                const layoutMeta = layouts.find((l) => l.id === asset.layoutId);
                const exportKey = `${asset.id}-png`;
                return (
                  <div
                    key={asset.id}
                    className="rounded-xl border border-theme-main bg-theme-card overflow-hidden flex flex-col justify-between"
                  >
                    <div
                      onClick={() => loadAssetIntoStudio(asset)}
                      className="p-4 bg-black/55 border-b border-theme-main aspect-[16/10] flex items-center justify-center overflow-hidden cursor-pointer group"
                    >
                      <div className="w-44 max-h-full rounded overflow-hidden shadow-lg border border-white/10 group-hover:scale-[1.02] transition-transform">
                        <BrandRoomArtboard
                          spec={{
                            eyebrow: asset.eyebrow,
                            headline: asset.headline,
                            subheadline: asset.subheadline,
                            bodyCopy: asset.bodyCopy,
                            ctaLabel: asset.ctaLabel,
                            layoutId: asset.layoutId,
                            illustrationId: asset.illustrationId,
                            contactTreatment: asset.contactTreatment,
                            categoryLabel: catMeta?.label,
                          }}
                          format={fmt}
                          palette={pal}
                          brandKit={brandKit}
                        />
                      </div>
                    </div>

                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="text-theme-muted truncate">
                            {fmt.aspectRatio} · {layoutMeta?.label || asset.layoutId}
                          </span>
                          <span
                            className={`font-bold uppercase shrink-0 ${
                              asset.status === "approved"
                                ? "text-emerald-400"
                                : asset.status === "in_review"
                                ? "text-amber-400"
                                : asset.status === "archived"
                                ? "text-zinc-400"
                                : "text-sky-400"
                            }`}
                          >
                            {asset.status.replace("_", " ")}
                          </span>
                        </div>

                        <h5 className="text-sm font-bold text-theme-main line-clamp-1">
                          {asset.title}
                        </h5>
                        <p className="text-xs text-theme-muted line-clamp-2">{asset.headline}</p>

                        <div className="text-[11px] font-mono text-theme-muted pt-1 flex items-center justify-between tabular-nums">
                          <span className="truncate">{asset.seriesTitle || catMeta?.label}</span>
                          {asset.scheduledDate && (
                            <span className="text-sky-400 shrink-0">{asset.scheduledDate}</span>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-theme-main flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => loadAssetIntoStudio(asset)}
                            className="px-3 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer"
                          >
                            Edit Studio
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShareTargetAsset(asset);
                              setShareModalOpen(true);
                            }}
                            title="Open Share & Export Distribution Kit"
                            className="px-2.5 py-1.5 rounded-lg border border-theme-main bg-theme-elevated text-xs font-medium text-theme-main cursor-pointer flex items-center gap-1 hover:border-theme-accent/50"
                          >
                            <Share2 className="w-3 h-3 text-sky-400" />
                            <span>Share</span>
                          </button>
                          <button
                            type="button"
                            disabled={exportingFormat === exportKey}
                            onClick={() => void handleExport("png", asset)}
                            title="Quick export PNG"
                            className="px-2.5 py-1.5 rounded-lg border border-theme-main bg-theme-elevated text-xs font-medium text-theme-main cursor-pointer flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>PNG</span>
                          </button>
                        </div>

                        {canMutate && (
                          <div className="flex items-center gap-1">
                            {asset.status !== "approved" && asset.status !== "archived" && (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(asset.id, "approved")}
                                title="Approve"
                                className="p-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteAsset(asset)}
                              title="Delete asset"
                              className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: 4-LAYER ALWAYS-ON IDEA ENGINE, MEMORY DIAGNOSTICS & SAVED BANK */}
      {subView === "ideas" && (
        <div className="space-y-5">
          {/* 4-Layer Architecture & Memory Freshness Panel */}
          {(generationStatus || memoryDiagnostics) && (
            <div className="rounded-xl border border-theme-main bg-theme-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs sm:text-sm font-bold text-theme-main uppercase tracking-wider">
                    4-Layer Brand Room Engine &amp; Memory Diagnostics
                  </h4>
                </div>
                {memoryDiagnostics && (
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    <span className="text-theme-muted">
                      Saved Bank: <strong className="text-theme-main">{memoryDiagnostics.totalSavedIdeas}</strong>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        memoryDiagnostics.freshnessPercent >= 75
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      Freshness {memoryDiagnostics.freshnessPercent}%
                    </span>
                  </div>
                )}
              </div>

              {generationStatus && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {[
                    generationStatus.layerA,
                    generationStatus.layerB,
                    generationStatus.layerC,
                    generationStatus.layerD,
                  ].map((layer, idx) => (
                    <div
                      key={layer.label}
                      className="rounded-lg border border-theme-main bg-theme-main/40 p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-theme-muted">LAYER {String.fromCharCode(65 + idx)}</span>
                        <span
                          className={
                            layer.status === "active"
                              ? "text-emerald-400 font-bold"
                              : "text-amber-400 font-bold"
                          }
                        >
                          {layer.status === "active" ? "ACTIVE" : "FALLBACK MODE"}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-theme-main leading-snug">
                        {layer.label}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {memoryDiagnostics && memoryDiagnostics.underrepresentedCategories.length > 0 && (
                <div className="pt-2 border-t border-theme-main flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-theme-muted">
                    Underrepresented Pillars (click to focus batch):
                  </span>
                  {memoryDiagnostics.underrepresentedCategories.map((catId) => {
                    const catMeta = categories.find((c) => c.id === catId);
                    return (
                      <button
                        key={catId}
                        type="button"
                        onClick={() => {
                          setIdeaCategory(catId as BrandRoomCategoryId);
                          void handleGenerateIdeas(catId as BrandRoomCategoryId, "combinatorial", true);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-medium text-amber-300 cursor-pointer"
                      >
                        + {catMeta?.label || catId.replace(/_/g, " ")}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Idea Generator Controls */}
          <div className="rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-theme-main flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-theme-accent" />
                  <span>Always-On Campaign &amp; Post Idea Generator</span>
                </h4>
                <p className="text-xs text-theme-muted mt-0.5">
                  Scored via trigram similarity against saved Brand Room headlines to keep every angle fresh.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-theme-main bg-theme-main/50 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIdeaMode("combinatorial");
                      void handleGenerateIdeas(undefined, "combinatorial", false);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      ideaMode === "combinatorial"
                        ? "bg-theme-accent text-white"
                        : "text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    Combinatorial Matrix
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdeaMode("curated_library");
                      void handleGenerateIdeas(undefined, "curated_library", false);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      ideaMode === "curated_library"
                        ? "bg-theme-accent text-white"
                        : "text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    Curated Library
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGenerateIdeas(undefined, undefined, true)}
                  disabled={generatingIdeas}
                  className="px-4 py-2 rounded-xl bg-theme-accent hover:opacity-95 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${generatingIdeas ? "animate-spin" : ""}`} />
                  <span>{generatingIdeas ? "Generating…" : "Generate Fresh Batch"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={ideaCategory}
                onChange={(e) => setIdeaCategory(e.target.value as BrandRoomCategoryId | "")}
                className="px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="">All Marketing Pillars</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={ideaSeriesId}
                onChange={(e) => setIdeaSeriesId(e.target.value)}
                className="px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="">All Recurring Series ({seriesList.length})</option>
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.cadence})
                  </option>
                ))}
              </select>
              <select
                value={ideaAudience}
                onChange={(e) => setIdeaAudience(e.target.value)}
                className="px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="All Audiences">Audience: All Audiences</option>
                <option value="Artists">Audience: Artists</option>
                <option value="Brands & Businesses">Audience: Brands &amp; Businesses</option>
              </select>
              <select
                value={ideaFormatId}
                onChange={(e) => setIdeaFormatId(e.target.value as BrandRoomFormatId | "")}
                className="px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="">All Social &amp; Editorial Formats</option>
                {formats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Generated Idea Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ideas.map((idea) => {
              const catMeta = categories.find((c) => c.id === idea.category);
              const fmtMeta = formats.find((f) => f.id === idea.formatId) || currentFormat;
              const palMeta = palettes.find((p) => p.id === idea.paletteId) || currentPalette;
              const hasSimWarn = (idea.similarityWarnings?.length || 0) > 0;
              return (
                <div
                  key={idea.id}
                  className="rounded-xl border border-theme-main bg-theme-card p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-24 shrink-0 rounded overflow-hidden border border-white/10 shadow">
                      <BrandRoomArtboard
                        spec={{
                          eyebrow: idea.seriesTitle.toUpperCase(),
                          headline: idea.headline,
                          subheadline: idea.subheadline,
                          bodyCopy: idea.keyMessage,
                          ctaLabel: idea.ctaLabel || "Explore KeedoHub",
                          layoutId: idea.layoutId,
                          illustrationId: idea.illustrationId,
                          contactTreatment: idea.contactTreatment,
                          categoryLabel: catMeta?.label,
                        }}
                        format={fmtMeta}
                        palette={palMeta}
                        brandKit={brandKit}
                      />
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-theme-muted">
                        <span className="text-red-400 font-bold">{idea.seriesTitle}</span>
                        <span>·</span>
                        <span>{fmtMeta.aspectRatio}</span>
                        {idea.pillar && (
                          <>
                            <span>·</span>
                            <span className="text-sky-400">{idea.pillar}</span>
                          </>
                        )}
                      </div>
                      <h5 className="text-sm font-bold text-theme-main leading-snug">
                        {idea.title}
                      </h5>
                      <p className="text-xs text-theme-muted line-clamp-2">{idea.headline}</p>
                      {(idea.problemSolved || idea.culturalContext) && (
                        <p className="text-[11px] text-theme-muted line-clamp-2">
                          {idea.problemSolved || idea.culturalContext}
                        </p>
                      )}
                      {hasSimWarn && (
                        <div className="px-2 py-1 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] text-amber-300 font-mono">
                          Similarity Alert ({Math.round((idea.similarityScore || 0) * 100)}% overlap with saved headline)
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-theme-main flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadIdeaIntoStudio(idea)}
                        className="px-3 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Open in Studio</span>
                      </button>
                      {canMutate && (
                        <>
                          <button
                            type="button"
                            disabled={savingIdeaId === idea.id}
                            onClick={() => void handleSaveIdeaToBank(idea)}
                            className="px-2.5 py-1.5 rounded-lg border border-theme-main bg-theme-elevated text-xs font-medium text-theme-main cursor-pointer flex items-center gap-1 disabled:opacity-50"
                          >
                            <Bookmark className="w-3 h-3 text-amber-400" />
                            <span>{savingIdeaId === idea.id ? "Saving…" : "Save Idea"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickSaveIdea(idea)}
                            className="px-2.5 py-1.5 rounded-lg border border-theme-main bg-theme-main/40 text-xs font-medium text-theme-muted hover:text-theme-main cursor-pointer"
                          >
                            Save Draft
                          </button>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyCaptionPack(
                          idea.id,
                          idea.headline,
                          idea.caption,
                          idea.hashtags.join(" ")
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs text-theme-muted hover:text-theme-main cursor-pointer flex items-center gap-1"
                    >
                      {copiedId === idea.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Saved Idea Bank & Pipeline Workflow */}
          <div className="rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
              <div>
                <h4 className="text-sm font-bold text-theme-main flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-amber-400" />
                  <span>Saved Idea Bank ({savedIdeas.length})</span>
                </h4>
                <p className="text-xs text-theme-muted">
                  Track ideas across brief, artwork production, review, and publication stages.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSavedIdeaOnlyFavorites((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer flex items-center gap-1 ${
                    savedIdeaOnlyFavorites
                      ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                      : "border-theme-main text-theme-muted hover:text-theme-main"
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>Favorites</span>
                </button>
                <select
                  value={savedIdeaFilterStatus}
                  onChange={(e) => setSavedIdeaFilterStatus(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="all">All Stages</option>
                  <option value="idea">Idea</option>
                  <option value="brief">Brief</option>
                  <option value="draft">Draft</option>
                  <option value="artwork">Artwork</option>
                  <option value="review">Review</option>
                  <option value="approved">Approved</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            {savedIdeas.length === 0 ? (
              <p className="text-xs text-theme-muted py-6 text-center">
                No ideas saved in your Idea Bank yet. Click &ldquo;Save Idea&rdquo; on any generated concept above.
              </p>
            ) : (
              <div className="space-y-2.5">
                {savedIdeas
                  .filter((it) => {
                    if (savedIdeaOnlyFavorites && !it.isFavorite) return false;
                    if (savedIdeaFilterStatus !== "all" && it.status !== savedIdeaFilterStatus) return false;
                    return true;
                  })
                  .map((saved) => (
                    <div
                      key={saved.id}
                      className="rounded-xl border border-theme-main bg-theme-main/30 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-theme-muted">
                          <span className="text-theme-accent font-bold uppercase">{saved.status}</span>
                          <span>·</span>
                          <span>{saved.pillar || saved.seriesTitle}</span>
                          <span>·</span>
                          <span>{saved.targetAudience}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-theme-main truncate">
                          {saved.title}
                        </div>
                        <div className="text-xs text-theme-muted line-clamp-1">
                          {saved.headline}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canMutate && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateSavedIdea(saved.id, { isFavorite: !saved.isFavorite })
                              }
                              title="Toggle favorite"
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                saved.isFavorite
                                  ? "border-amber-500/50 bg-amber-500/15 text-amber-400"
                                  : "border-theme-main text-theme-muted hover:text-theme-main"
                              }`}
                            >
                              <Star className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateSavedIdea(saved.id, { isPinned: !saved.isPinned })
                              }
                              title="Pin idea"
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                saved.isPinned
                                  ? "border-sky-500/50 bg-sky-500/15 text-sky-400"
                                  : "border-theme-main text-theme-muted hover:text-theme-main"
                              }`}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                            </button>
                            <select
                              value={saved.status}
                              onChange={(e) =>
                                void handleUpdateSavedIdea(saved.id, {
                                  status: e.target.value as BrandRoomIdeaStatus,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                            >
                              <option value="idea">Idea</option>
                              <option value="brief">Brief</option>
                              <option value="draft">Draft</option>
                              <option value="artwork">Artwork</option>
                              <option value="review">Review</option>
                              <option value="approved">Approved</option>
                              <option value="scheduled">Scheduled</option>
                              <option value="published">Published</option>
                              <option value="archived">Archived</option>
                            </select>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => loadIdeaIntoStudio(saved)}
                          className="px-2.5 py-1 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer"
                        >
                          Open in Studio
                        </button>
                        {canMutate && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteSavedIdea(saved.id)}
                            className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            title="Delete saved idea"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: SPACIOUS STUDIO CANVAS & DIRECTION WORKBENCH */}
      {subView === "studio" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT: CLEAN TABBED STUDIO INSPECTOR (6 cols) */}
          <div className="xl:col-span-6 rounded-xl border border-theme-main bg-theme-card overflow-hidden">
            <div className="px-4 py-3 border-b border-theme-main flex flex-wrap items-center justify-between gap-2 bg-theme-main/30">
              <div className="flex items-center gap-1">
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
                        ? "bg-theme-elevated text-theme-main border border-theme-main"
                        : "text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {editingAsset && (
                <span className="text-[11px] font-mono uppercase text-sky-400">
                  {editingAsset.status.replace("_", " ")}
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {inspectorSection === "brief" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        Asset Title
                      </label>
                      <input
                        type="text"
                        value={title}
                        disabled={!canMutate}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        Marketing Pillar ({categories.length})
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
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        Collection ({collections.length})
                      </label>
                      <select
                        value={collectionId}
                        disabled={!canMutate}
                        onChange={(e) => setCollectionId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      >
                        <option value="">Standalone Studio Asset</option>
                        {collections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        Scheduled Date (Calendar)
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        disabled={!canMutate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      />
                    </div>
                  </div>

                  {/* Custom Editorial Illustration Family Selector */}
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                      Editorial Vector Illustration ({illustrations.length})
                    </label>
                    <select
                      value={illustrationId}
                      disabled={!canMutate}
                      onChange={(e) =>
                        setIllustrationId(e.target.value as BrandRoomIllustrationId)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main font-medium"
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
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        Topic Hook
                      </label>
                      <input
                        type="text"
                        value={topic}
                        disabled={!canMutate}
                        onChange={(e) => setTopic(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        Target Audience
                      </label>
                      <input
                        type="text"
                        value={targetAudience}
                        disabled={!canMutate}
                        onChange={(e) => setTargetAudience(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      />
                    </div>
                  </div>

                  {canMutate && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleAiCompose()}
                          disabled={composing}
                          className="px-4 py-2 rounded-xl bg-theme-accent hover:opacity-95 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className={`w-3.5 h-3.5 ${composing ? "animate-spin" : ""}`} />
                          <span>{composing ? "Composing…" : "Generate Art Direction + Variants"}</span>
                        </button>
                        <span className="text-[11px] font-mono text-theme-muted">
                          Source: <strong className="text-theme-main">{aiSource}</strong>
                        </span>
                      </div>
                      {similarityWarnings.length > 0 && (
                        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200 space-y-1">
                          <div className="font-semibold flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>Headline Similarity Alert</span>
                          </div>
                          <p className="text-[11px] text-amber-200/90">
                            Matches &ldquo;{similarityWarnings[0].targetHeadline}&rdquo; (
                            {Math.round(similarityWarnings[0].similarityScore * 100)}% overlap). Adjust topic hook for fresher differentiation.
                          </p>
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
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        Eyebrow Tag
                      </label>
                      <input
                        type="text"
                        value={eyebrow}
                        disabled={!canMutate}
                        onChange={(e) => setEyebrow(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                        CTA Button Label
                      </label>
                      <input
                        type="text"
                        value={ctaLabel}
                        disabled={!canMutate}
                        onChange={(e) => setCtaLabel(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                      Display Headline
                    </label>
                    <input
                      type="text"
                      value={headline}
                      disabled={!canMutate}
                      onChange={(e) => setHeadline(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-semibold text-theme-main"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                      Subheadline
                    </label>
                    <textarea
                      rows={2}
                      value={subheadline}
                      disabled={!canMutate}
                      onChange={(e) => setSubheadline(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>

                  {/* Verified Contact Treatment Rule */}
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                      Contact &amp; Identity Placement ({contactTreatments.length})
                    </label>
                    <select
                      value={contactTreatment}
                      disabled={!canMutate}
                      onChange={(e) =>
                        setContactTreatment(e.target.value as BrandRoomContactTreatmentId)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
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
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                        Ready-to-Post Caption &amp; Hashtags
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          void copyCaptionPack("caption-box", headline, caption, hashtagsText)
                        }
                        className="text-[11px] font-semibold text-theme-accent hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === "caption-box" ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>Copy Caption Pack</span>
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={caption}
                      disabled={!canMutate}
                      onChange={(e) => setCaption(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
                      <input
                        type="text"
                        value={hashtagsText}
                        disabled={!canMutate}
                        onChange={(e) => setHashtagsText(e.target.value)}
                        placeholder="#KeedoHub, #CreativeOS"
                        className="w-full px-3 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                      />
                      <input
                        type="text"
                        value={altText}
                        disabled={!canMutate}
                        onChange={(e) => setAltText(e.target.value)}
                        placeholder="Accessibility Alt Text"
                        className="w-full px-3 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      />
                    </div>
                  </div>
                </>
              )}

              {inspectorSection === "variants" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-theme-muted">
                      Preview and adapt copy across multi-channel formats while keeping your illustration &amp; Brand Kit lockup aligned.
                    </p>
                    {canMutate && editingAssetId && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={repurposing}
                          onClick={() => void handleRepurposeAsset("ig_story", false)}
                          className="px-2.5 py-1 rounded-lg border border-theme-main bg-theme-elevated text-[11px] font-semibold text-theme-main flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Repeat className="w-3 h-3 text-sky-400" />
                          <span>Add Story Variant</span>
                        </button>
                        <button
                          type="button"
                          disabled={repurposing}
                          onClick={() => void handleRepurposeAsset("linkedin_post", true)}
                          className="px-2.5 py-1 rounded-lg border border-theme-main bg-theme-elevated text-[11px] font-semibold text-theme-main flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Repeat className="w-3 h-3 text-emerald-400" />
                          <span>Clone LinkedIn Draft</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {variants.length === 0 ? (
                    <div className="p-6 rounded-xl border border-theme-main bg-theme-main/30 text-center space-y-2">
                      <p className="text-xs text-theme-muted">
                        Click &ldquo;Generate Art Direction + Variants&rdquo; in Brief &amp; Illustration to populate Square, Story, X, and LinkedIn cuts.
                      </p>
                      <button
                        type="button"
                        onClick={() => setInspectorSection("brief")}
                        className="px-3 py-1.5 rounded-lg border border-theme-main text-xs font-semibold text-theme-main cursor-pointer"
                      >
                        Go to Brief &amp; Illustration
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {variants.map((v) => {
                        const fMeta = formats.find((f) => f.id === v.formatId);
                        const isActive = formatId === v.formatId;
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
                            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                              isActive
                                ? "border-theme-accent bg-theme-accent/10"
                                : "border-theme-main bg-theme-main/30 hover:border-theme-accent/40"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                              <span className="font-bold text-theme-main">
                                {fMeta?.label || v.formatId}
                              </span>
                              <span className="text-theme-muted">{fMeta?.aspectRatio}</span>
                            </div>
                            <div className="text-xs font-semibold text-theme-main line-clamp-1">
                              {v.headline}
                            </div>
                            <div className="text-[11px] text-theme-muted line-clamp-1">
                              {v.layoutId.replace(/_/g, " ")}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 12 Composition Family Grid + 6 Palette Swatches */}
              <div className="pt-4 border-t border-theme-main space-y-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                  Visual Composition Architecture ({layouts.length})
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {layouts.map((l) => {
                    const selected = layoutId === l.id;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        disabled={!canMutate}
                        onClick={() => setLayoutId(l.id)}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                          selected
                            ? "border-theme-accent bg-theme-accent/10 text-theme-main"
                            : "border-theme-main bg-theme-main/30 text-theme-muted hover:text-theme-main hover:border-theme-accent/40"
                        }`}
                      >
                        <div className="text-theme-accent">
                          <LayoutMiniGlyph layoutId={l.id} />
                        </div>
                        <div className="text-[11px] font-semibold leading-tight text-theme-main line-clamp-1">
                          {l.label}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1.5">
                    Color Token System ({palettes.length})
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {palettes.map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        disabled={!canMutate}
                        onClick={() => setPaletteId(pal.id)}
                        className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer transition-all ${
                          paletteId === pal.id
                            ? "border-theme-accent bg-theme-elevated"
                            : "border-theme-main bg-theme-main/40 hover:border-theme-accent/40"
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded shrink-0 border border-white/15"
                          style={{ backgroundColor: pal.background }}
                        />
                        <span
                          className="w-2 h-4 rounded shrink-0"
                          style={{ backgroundColor: pal.accent }}
                        />
                        <span className="text-[11px] truncate text-theme-main font-medium">
                          {pal.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {canMutate && (
                <div className="pt-4 border-t border-theme-main flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveDraft()}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {saving ? "Saving…" : editingAssetId ? "Save Updates" : "Save Asset Draft"}
                  </button>

                  {editingAsset && editingAsset.status === "draft" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(editingAsset.id, "in_review")}
                      className="px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-semibold cursor-pointer"
                    >
                      Submit Review
                    </button>
                  )}

                  {editingAsset &&
                    (editingAsset.status === "draft" || editingAsset.status === "in_review") && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(editingAsset.id, "approved")}
                        className="px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-semibold cursor-pointer"
                      >
                        Approve Asset
                      </button>
                    )}

                  {editingAsset && (
                    <button
                      type="button"
                      onClick={() => void handleDuplicateAsset(editingAsset)}
                      className="px-3 py-2 rounded-xl border border-theme-main bg-theme-main/60 hover:bg-theme-elevated text-theme-main text-xs font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: SPACIOUS ARTBOARD STAGE (6 cols) */}
          <div className="xl:col-span-6 space-y-4 xl:sticky xl:top-20">
            <div className="rounded-xl border border-theme-main bg-theme-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-theme-main flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-theme-accent" />
                    <span>Live Artboard Stage</span>
                  </h4>
                  <p className="text-[11px] font-mono tabular-nums text-theme-muted">
                    {currentFormat.label} · {currentFormat.width}×{currentFormat.height}px
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                    showGuides
                      ? "border-sky-400/60 bg-sky-500/15 text-sky-300"
                      : "border-theme-main bg-theme-main/50 text-theme-muted"
                  }`}
                >
                  <Grid className="w-3 h-3" />
                  <span>Guides</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {formats.map((f) => {
                  const active = formatId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormatId(f.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer transition-colors ${
                        active
                          ? "border-theme-accent bg-theme-accent/15 text-theme-main font-semibold"
                          : "border-theme-main bg-theme-main/40 text-theme-muted hover:text-theme-main"
                      }`}
                    >
                      {f.label
                        .replace(/\s*\(.*?\)/g, "")
                        .replace(/^Instagram\s+/i, "IG ")
                        .replace(/^YouTube\s+/i, "YT ")
                        .replace(/^Facebook\s+/i, "FB ")
                        .replace(/^LinkedIn\s+/i, "LI ")}{" "}
                      {f.aspectRatio}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-theme-main bg-[#07080A] p-4 sm:p-6 flex items-center justify-center overflow-hidden min-h-[340px]">
                <div
                  className="w-full shadow-2xl rounded-lg overflow-hidden border border-white/10"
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
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                    Export &amp; Distribute Production Asset
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShareTargetAsset(editingAsset);
                      setShareModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-theme-accent hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Open Share Kit</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={() => void handleExport("png")}
                    className="px-2.5 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FileImage className="w-3.5 h-3.5 text-emerald-400" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={() => void handleExport("jpeg")}
                    className="px-2.5 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-400" />
                    <span>JPEG</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={() => void handleExport("svg")}
                    className="px-2.5 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    <span>SVG</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={() => void handleExport("pdf")}
                    className="px-2.5 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FileText className="w-3.5 h-3.5 text-rose-400" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport("copy_pack")}
                    className="px-2.5 py-2 rounded-xl border border-theme-main bg-theme-main/60 hover:bg-theme-elevated text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer col-span-2 sm:col-span-1"
                  >
                    <Copy className="w-3.5 h-3.5 text-theme-muted" />
                    <span>Copy</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 5: CONTENT CALENDAR & MANUAL DISTRIBUTION LOG */}
      {subView === "calendar" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-main pb-3">
              <div>
                <h4 className="text-sm font-bold text-theme-main flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-theme-accent" />
                  <span>Scheduled Content Calendar ({scheduledAssets.length} queued)</span>
                </h4>
                <p className="text-xs text-theme-muted">
                  Practical campaign schedule organizing your approved and draft visuals across channels cleanly.
                </p>
              </div>
            </div>

            {scheduledAssets.length === 0 ? (
              <p className="text-xs text-theme-muted py-6 text-center">
                No assets have a scheduled date assigned yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {scheduledAssets.map((a) => {
                  const fmt = formats.find((f) => f.id === a.formatId) || currentFormat;
                  return (
                    <div
                      key={a.id}
                      className="rounded-xl border border-theme-main bg-theme-main/40 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          <span className="text-sky-400 font-bold">{a.scheduledDate}</span>
                          <span>·</span>
                          <span className="text-theme-muted truncate">{fmt.channel}</span>
                        </div>
                        <div className="text-xs font-bold text-theme-main truncate">{a.title}</div>
                        <div className="text-[11px] text-theme-muted truncate">
                          {a.seriesTitle || a.category.replace("_", " ")} · {a.status}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => loadAssetIntoStudio(a)}
                          className="px-2.5 py-1 rounded-lg bg-theme-elevated hover:bg-theme-card text-[11px] font-semibold text-theme-main border border-theme-main cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {canMutate && unscheduledAssets.length > 0 && (
              <div className="pt-3 border-t border-theme-main space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                  Quick-Schedule Unscheduled Assets ({unscheduledAssets.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {unscheduledAssets.slice(0, 6).map((a) => (
                    <div
                      key={a.id}
                      className="px-2.5 py-1.5 rounded-lg border border-theme-main bg-theme-main/40 flex items-center gap-2 text-xs"
                    >
                      <span className="font-medium text-theme-main truncate max-w-[160px]">
                        {a.title}
                      </span>
                      <input
                        type="date"
                        onChange={(e) => void handleAssignScheduledDate(a.id, e.target.value)}
                        className="px-1.5 py-0.5 rounded bg-theme-input border border-theme-main text-[11px] text-theme-main"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
              <div className="space-y-1 border-b border-theme-main pb-3">
                <h4 className="text-sm font-bold text-theme-main">
                  Log Channel Schedule or Publication
                </h4>
                <p className="text-xs text-theme-muted">
                  Direct social API auto-publishing is not connected. Export artwork in Studio Canvas and log scheduled or published URLs here.
                </p>
              </div>

              {assets.length === 0 ? (
                <p className="text-xs text-theme-muted">
                  Save at least one Brand Room asset before logging distribution.
                </p>
              ) : (
                <form onSubmit={handleRecordPublication} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Brand Room Asset
                    </label>
                    <select
                      value={pubAssetId}
                      disabled={!canMutate}
                      onChange={(e) => setPubAssetId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      {assets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                        Platform
                      </label>
                      <select
                        value={pubPlatform}
                        disabled={!canMutate}
                        onChange={(e) => setPubPlatform(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      >
                        <option value="Instagram">Instagram</option>
                        <option value="Instagram Stories">Instagram Stories</option>
                        <option value="X / Twitter">X / Twitter</option>
                        <option value="LinkedIn">LinkedIn</option>
                        <option value="Facebook">Facebook</option>
                        <option value="TikTok">TikTok</option>
                        <option value="YouTube">YouTube</option>
                        <option value="Blog / Web">Blog / Web</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                        Record State
                      </label>
                      <select
                        value={pubStatus}
                        disabled={!canMutate}
                        onChange={(e) =>
                          setPubStatus(e.target.value as "scheduled_manual" | "published_manual")
                        }
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      >
                        <option value="published_manual">Published Manually</option>
                        <option value="scheduled_manual">Scheduled in Buffer/Meta</option>
                      </select>
                    </div>
                  </div>

                  {pubStatus === "scheduled_manual" && (
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                        Scheduled Date / Time
                      </label>
                      <input
                        type="datetime-local"
                        value={pubScheduledFor}
                        disabled={!canMutate}
                        onChange={(e) => setPubScheduledFor(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Live Post URL (https://...)
                    </label>
                    <input
                      type="url"
                      value={pubUrl}
                      disabled={!canMutate}
                      onChange={(e) => setPubUrl(e.target.value)}
                      placeholder="https://instagram.com/p/..."
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                      Operator Notes
                    </label>
                    <input
                      type="text"
                      value={pubNotes}
                      disabled={!canMutate}
                      onChange={(e) => setPubNotes(e.target.value)}
                      placeholder="Campaign context or UTM note"
                      className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>

                  {canMutate && (
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer"
                    >
                      Record Distribution Entry
                    </button>
                  )}
                </form>
              )}
            </div>

            <div className="lg:col-span-7 rounded-xl border border-theme-main bg-theme-card p-5 space-y-3">
              <h4 className="text-sm font-bold text-theme-main border-b border-theme-main pb-3">
                Recorded Publications &amp; Exports
              </h4>
              {assets.every((a) => !a.publicationLog?.length && !a.exportHistory?.length) ? (
                <p className="text-xs text-theme-muted py-6 text-center">
                  No exports or manual social posts logged yet.
                </p>
              ) : (
                <div className="divide-y divide-theme-main max-h-[520px] overflow-y-auto pr-1">
                  {assets
                    .filter((a) => (a.publicationLog?.length || 0) > 0 || (a.exportHistory?.length || 0) > 0)
                    .map((a) => (
                      <div key={a.id} className="py-3 first:pt-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-theme-main">{a.title}</span>
                          <span className="text-[11px] font-mono tabular-nums text-theme-muted">
                            {a.exportHistory?.length || 0} exports · {a.publicationLog?.length || 0} posts
                          </span>
                        </div>
                        {(a.publicationLog || []).map((entry) => (
                          <div
                            key={entry.id}
                            className="text-xs flex flex-wrap items-center justify-between gap-2 pl-3 border-l border-theme-main"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-sky-400">
                                {entry.platform}
                              </span>
                              <span className="text-theme-muted">·</span>
                              <span className="text-theme-muted">
                                {entry.status === "scheduled_manual"
                                  ? `Scheduled (${entry.scheduledFor || "TBD"})`
                                  : "Published Manually"}
                              </span>
                              {entry.notes && (
                                <span className="text-theme-muted">— {entry.notes}</span>
                              )}
                            </div>
                            {entry.publishedUrl && (
                              <a
                                href={entry.publishedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-theme-accent hover:underline flex items-center gap-1 font-mono"
                              >
                                <span>View</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 6: OFFICIAL KEEDOHUB BRAND KIT & VERIFIED CONTACTS */}
      {subView === "brand-kit" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Official KH Vector Lockup Previews */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
              <div>
                <h4 className="text-sm font-bold text-theme-main">
                  Official KeedoHub Primary Identity
                </h4>
                <p className="text-xs text-theme-muted mt-0.5">
                  All Brand Room visuals &amp; SVG/PNG/JPEG/PDF exports render the authentic geometric KH vector mark.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <KeedohubBrandCard mode="dark" />
                <KeedohubBrandCard mode="light" />
              </div>
              <div className="rounded-xl border border-theme-main bg-theme-main/40 p-3.5 space-y-2 text-xs">
                <div className="font-bold text-theme-main">Verified in Repository Codebase:</div>
                <div className="flex items-center gap-2 text-theme-muted">
                  <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="font-mono text-theme-main">https://keedohub.com.ng</span>
                </div>
                <div className="flex items-center gap-2 text-theme-muted">
                  <PhoneCall className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="font-mono text-theme-main">+234-810-446-5924 (WhatsApp/Phone)</span>
                </div>
                <div className="flex items-center gap-2 text-theme-muted">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-theme-main">Lagos, Nigeria</span>
                </div>
                <div className="flex items-center gap-2 text-theme-muted">
                  <Mail className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-mono text-theme-main">official_keedohub@gmail.com (gated until confirmed)</span>
                </div>
                <div className="pt-1 flex items-start gap-2 text-amber-300/90 text-[11px]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Email is withheld from artwork exports until owner-confirmed below, and social handles remain blank unless configured—keeping every exported contact strip accurate.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Editable Official Brand Kit & Contacts Form */}
          <form
            onSubmit={handleSaveBrandKit}
            className="lg:col-span-7 rounded-xl border border-theme-main bg-theme-card p-5 space-y-4"
          >
            <div className="border-b border-theme-main pb-3 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-theme-main">
                  Configure Brand Kit &amp; Output Contact Details
                </h4>
                <p className="text-xs text-theme-muted">
                  Updates synchronize live across Studio Canvas and every artwork footer or contact card.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Brand Name
                </label>
                <input
                  type="text"
                  value={kitForm.brandName}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, brandName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Base Location
                </label>
                <input
                  type="text"
                  value={kitForm.location}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, location: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                Primary Tagline
              </label>
              <input
                type="text"
                value={kitForm.tagline}
                disabled={!canMutate}
                onChange={(e) => setKitForm({ ...kitForm, tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold uppercase text-theme-muted">
                    Official Email
                  </label>
                  {kitForm.emailConfirmedByOwner ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      Confirmed by Owner
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      Pending Owner Confirmation
                    </span>
                  )}
                </div>
                <input
                  type="email"
                  value={kitForm.officialEmail}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, officialEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
                <label className="flex items-start gap-2 mt-2 text-[11px] text-theme-muted cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(kitForm.emailConfirmedByOwner)}
                    disabled={!canMutate}
                    onChange={(e) =>
                      setKitForm({ ...kitForm, emailConfirmedByOwner: e.target.checked })
                    }
                    className="mt-0.5 rounded border-theme-main text-theme-accent focus:ring-theme-accent"
                  />
                  <span>
                    Embed official email on promotional creatives (uncheck to protect exported artwork from unconfirmed address and display verified <strong>keedohub.com.ng</strong> instead).
                  </span>
                </label>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Phone / WhatsApp Number (Verified)
                </label>
                <input
                  type="text"
                  value={kitForm.whatsappNumber}
                  disabled={!canMutate}
                  onChange={(e) =>
                    setKitForm({
                      ...kitForm,
                      whatsappNumber: e.target.value,
                      phoneNumber: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1 flex items-center gap-1">
                  <Globe className="w-3 h-3 text-emerald-400" />
                  <span>Production Website URL (Verified)</span>
                </label>
                <input
                  type="url"
                  value={kitForm.websiteUrl || ""}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, websiteUrl: e.target.value })}
                  placeholder="https://keedohub.com.ng"
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  WhatsApp Direct Link
                </label>
                <input
                  type="url"
                  value={kitForm.whatsappUrl || ""}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, whatsappUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  Instagram Handle
                </label>
                <input
                  type="text"
                  value={kitForm.instagramHandle || ""}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, instagramHandle: e.target.value })}
                  placeholder="@keedohub (optional)"
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  X / Twitter Handle
                </label>
                <input
                  type="text"
                  value={kitForm.xHandle || ""}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, xHandle: e.target.value })}
                  placeholder="@keedohub (optional)"
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-theme-muted mb-1">
                  LinkedIn Handle
                </label>
                <input
                  type="text"
                  value={kitForm.linkedinHandle || ""}
                  disabled={!canMutate}
                  onChange={(e) => setKitForm({ ...kitForm, linkedinHandle: e.target.value })}
                  placeholder="company/keedohub (optional)"
                  className="w-full px-3 py-2 rounded-lg bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
                />
              </div>
            </div>

            {canMutate && (
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={savingKit}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingKit ? "Saving…" : "Save Official Brand Kit"}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Share, Export Pack & Manual Channel Handoff Modal */}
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
                : hashtagsText
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean)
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
