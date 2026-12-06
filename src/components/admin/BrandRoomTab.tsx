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
  RefreshCw,
  FolderPlus,
  ShieldAlert,
  ExternalLink,
  Eye,
  Grid,
  Wand2,
} from "lucide-react";
import { api } from "../../services/api";
import {
  BrandRoomAsset,
  BrandRoomAssetStatus,
  BrandRoomCategoryId,
  BrandRoomCategoryMeta,
  BrandRoomCollection,
  BrandRoomFormatId,
  BrandRoomFormatMeta,
  BrandRoomLayoutId,
  BrandRoomLayoutMeta,
  BrandRoomPaletteMeta,
  SystemAdminRole,
} from "../../types";
import {
  BrandRoomArtboard,
  downloadBrandRoomJpeg,
  downloadBrandRoomPdf,
  downloadBrandRoomPng,
  downloadBrandRoomSvg,
} from "./brandRoomRenderer";

interface BrandRoomTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

type StudioSubView = "studio" | "library" | "distribution";

export const BrandRoomTab: React.FC<BrandRoomTabProps> = ({ currentUserRole, onRefreshStats }) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [subView, setSubView] = useState<StudioSubView>("studio");

  const [categories, setCategories] = useState<BrandRoomCategoryMeta[]>([]);
  const [formats, setFormats] = useState<BrandRoomFormatMeta[]>([]);
  const [layouts, setLayouts] = useState<BrandRoomLayoutMeta[]>([]);
  const [palettes, setPalettes] = useState<BrandRoomPaletteMeta[]>([]);
  const [collections, setCollections] = useState<BrandRoomCollection[]>([]);
  const [assets, setAssets] = useState<BrandRoomAsset[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [composing, setComposing] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Studio Composer Form State
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [title, setTitle] = useState("KeedoHub Artist OS Launch Visual");
  const [category, setCategory] = useState<BrandRoomCategoryId>("platform_awareness");
  const [collectionId, setCollectionId] = useState<string>("");
  const [objective, setObjective] = useState("Establish category authority and drive signups");
  const [targetAudience, setTargetAudience] = useState("Artists & Independent Brands");
  const [topic, setTopic] = useState("One Operating System for Releases & Brand Operations");
  const [keyMessage, setKeyMessage] = useState(
    "Replace scattered docs and one-off prompts with persistent Creative OS workflows."
  );
  const [formatId, setFormatId] = useState<BrandRoomFormatId>("ig_feed");
  const [layoutId, setLayoutId] = useState<BrandRoomLayoutId>("swiss_editorial");
  const [paletteId, setPaletteId] = useState<string>("keedo_crimson_obsidian");
  const [eyebrow, setEyebrow] = useState("KEEDOHUB · CREATIVE OS");
  const [headline, setHeadline] = useState("One Creative OS for Releases, Briefs & Brand Assets.");
  const [subheadline, setSubheadline] = useState(
    "Persistent DNA, studio production, and release sequencing inside a unified workspace."
  );
  const [bodyCopy, setBodyCopy] = useState(
    "Built for independent music artists and growing businesses who ship consistently."
  );
  const [ctaLabel, setCtaLabel] = useState("Start Free Workspace");
  const [caption, setCaption] = useState(
    "Your creative work deserves infrastructure, not scattered tabs.\n\nStep inside KeedoHub — Artist OS + Brand OS."
  );
  const [hashtagsText, setHashtagsText] = useState("#KeedoHub, #CreativeOS, #ArtistOS, #BrandOS");
  const [altText, setAltText] = useState("KeedoHub editorial campaign artwork");
  const [aiSource, setAiSource] = useState<"gemini" | "editorial_engine" | "manual">("manual");
  const [variants, setVariants] = useState<BrandRoomAsset["variants"]>([]);
  const [showGuides, setShowGuides] = useState(false);

  // Library Filters
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Quick Collection Creator
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [newCollectionChannel, setNewCollectionChannel] = useState("Instagram & X");

  // Manual Publication Logger State
  const [pubAssetId, setPubAssetId] = useState<string>("");
  const [pubPlatform, setPubPlatform] = useState<string>("Instagram");
  const [pubStatus, setPubStatus] = useState<"scheduled_manual" | "published_manual">("published_manual");
  const [pubScheduledFor, setPubScheduledFor] = useState<string>("");
  const [pubUrl, setPubUrl] = useState<string>("");
  const [pubNotes, setPubNotes] = useState<string>("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [metaRes, colRes, assetRes] = await Promise.all([
        api.admin.brandRoom.getMeta(),
        api.admin.brandRoom.listCollections(),
        api.admin.brandRoom.listAssets(),
      ]);
      setCategories(metaRes.categories || []);
      setFormats(metaRes.formats || []);
      setLayouts(metaRes.layouts || []);
      setPalettes(metaRes.palettes || []);
      setCollections(colRes.collections || []);
      setAssets(assetRes.assets || []);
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
        label: "Instagram Feed (1:1)",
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
    setPaletteId(asset.paletteId);
    setEyebrow(asset.eyebrow);
    setHeadline(asset.headline);
    setSubheadline(asset.subheadline);
    setBodyCopy(asset.bodyCopy);
    setCtaLabel(asset.ctaLabel);
    setCaption(asset.caption);
    setHashtagsText((asset.hashtags || []).join(", "));
    setAltText(asset.altText || "");
    setAiSource(asset.aiSource || "manual");
    setVariants(asset.variants || []);
    setSubView("studio");
    setNotice({ type: "info", text: `Loaded "${asset.title}" into Studio Composer.` });
  };

  const resetStudioNew = () => {
    setEditingAssetId(null);
    setTitle("New KeedoHub Campaign Visual");
    setAiSource("manual");
    setVariants([]);
    setNotice({ type: "info", text: "Started a fresh Studio composition." });
  };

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
      if (c.recommendedPaletteId) setPaletteId(c.recommendedPaletteId);
      if (Array.isArray(c.variants)) setVariants(c.variants);
      setAiSource(res.source);
      setNotice({
        type: "success",
        text: `Generated art direction & channel variants via ${
          res.source === "gemini" ? "Gemini AI" : "KeedoHub Editorial Engine"
        }.`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to generate creative composition." });
    } finally {
      setComposing(false);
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
      paletteId,
      eyebrow,
      headline,
      subheadline,
      bodyCopy,
      ctaLabel,
      caption,
      hashtags,
      altText,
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

  const handleStatusChange = async (assetId: string, nextStatus: BrandRoomAssetStatus) => {
    if (!canMutate) return;
    setNotice(null);
    try {
      const res = await api.admin.brandRoom.updateStatus(assetId, nextStatus);
      setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
      setNotice({ type: "success", text: `Asset status updated to ${nextStatus.replace("_", " ")}.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Status transition failed." });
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
        paletteId: asset.paletteId,
        eyebrow: asset.eyebrow,
        headline: asset.headline,
        subheadline: asset.subheadline,
        bodyCopy: asset.bodyCopy,
        ctaLabel: asset.ctaLabel,
        caption: asset.caption,
        hashtags: asset.hashtags,
        altText: asset.altText,
        aiAssisted: asset.aiAssisted,
        aiSource: asset.aiSource,
        variants: asset.variants,
      });
      setAssets((prev) => [res.asset, ...prev]);
      loadAssetIntoStudio(res.asset);
      setNotice({ type: "success", text: `Duplicated "${asset.title}" as a fresh draft in Studio.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Duplicate failed." });
    }
  };

  const handleExport = async (kind: "png" | "jpeg" | "svg" | "pdf" | "copy_pack") => {
    setExportingFormat(kind);
    try {
      const spec = {
        eyebrow,
        headline,
        subheadline,
        bodyCopy,
        ctaLabel,
        layoutId,
        categoryLabel: currentCategoryMeta?.label || "CREATIVE OS",
      };
      if (kind === "png") {
        await downloadBrandRoomPng(spec, currentFormat, currentPalette, title);
      } else if (kind === "jpeg") {
        await downloadBrandRoomJpeg(spec, currentFormat, currentPalette, title);
      } else if (kind === "svg") {
        downloadBrandRoomSvg(spec, currentFormat, currentPalette, title);
      } else if (kind === "pdf") {
        await downloadBrandRoomPdf(spec, currentFormat, currentPalette, title);
      } else {
        const packText = `${headline}\n\n${caption}\n\n${hashtagsText}`;
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(packText);
        }
      }

      if (editingAssetId && canMutate) {
        const res = await api.admin.brandRoom.recordExport(editingAssetId, {
          format: kind,
          width: currentFormat.width,
          height: currentFormat.height,
        });
        setAssets((prev) => prev.map((a) => (a.id === res.asset.id ? res.asset : a)));
      }

      setNotice({
        type: "success",
        text:
          kind === "copy_pack"
            ? "Copied social caption & hashtags to clipboard."
            : `Exported ${kind.toUpperCase()} (${currentFormat.width}×${currentFormat.height}px).`,
      });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || `Export (${kind}) failed.` });
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !newCollectionName.trim()) return;
    try {
      const res = await api.admin.brandRoom.createCollection({
        name: newCollectionName.trim(),
        category,
        targetChannel: newCollectionChannel,
      });
      setCollections((prev) => [res.collection, ...prev]);
      setCollectionId(res.collection.id);
      setNewCollectionName("");
      setShowCollectionModal(false);
      setNotice({ type: "success", text: `Collection "${res.collection.name}" created.` });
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
      setNotice({ type: "success", text: `Logged manual distribution entry for ${pubPlatform}.` });
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to record distribution log." });
    }
  };

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (filterCategory !== "all" && a.category !== filterCategory) return false;
      if (filterStatus !== "all" && a.status !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${a.title} ${a.headline} ${a.topic} ${a.targetAudience}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, filterCategory, filterStatus, searchQuery]);

  const approvedCount = assets.filter((a) => a.status === "approved").length;
  const pubLogsCount = assets.reduce((acc, a) => acc + (a.publicationLog?.length || 0), 0);

  if (loading && categories.length === 0) {
    return (
      <div className="flex items-center justify-center py-20 text-theme-muted gap-2 text-xs">
        <RefreshCw className="w-4 h-4 animate-spin text-theme-accent" />
        <span>Loading KeedoHub Brand Room Studio…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Studio Isolation & Role Banner */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-rose-500/15 text-rose-400 border border-rose-500/30">
              INTERNAL KEEDOHUB STUDIO
            </span>
            <span className="text-[11px] text-theme-muted font-mono">
              Strictly isolated from customer workspaces & deliverables
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-bold font-['Space_Grotesk'] text-theme-main">
            KeedoHub Brand Room — Creative Marketing Growth Studio
          </h3>
          {!canMutate && (
            <p className="text-xs text-amber-400 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Support role active: read-only access to Brand Room library and exports.</span>
            </p>
          )}
        </div>

        {/* Metrics Summary */}
        <div className="grid grid-cols-4 gap-2 sm:gap-3 shrink-0">
          <div className="px-3 py-2 rounded-xl border border-theme-main bg-theme-main/60 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-theme-main">{assets.length}</div>
            <div className="text-[10px] text-theme-muted uppercase">Assets</div>
          </div>
          <div className="px-3 py-2 rounded-xl border border-theme-main bg-theme-main/60 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-emerald-400">{approvedCount}</div>
            <div className="text-[10px] text-theme-muted uppercase">Approved</div>
          </div>
          <div className="px-3 py-2 rounded-xl border border-theme-main bg-theme-main/60 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-theme-main">{collections.length}</div>
            <div className="text-[10px] text-theme-muted uppercase">Series</div>
          </div>
          <div className="px-3 py-2 rounded-xl border border-theme-main bg-theme-main/60 text-center">
            <div className="text-base font-bold font-mono tabular-nums text-blue-400">{pubLogsCount}</div>
            <div className="text-[10px] text-theme-muted uppercase">Logged</div>
          </div>
        </div>
      </div>

      {/* Sub-navigation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl border border-theme-main bg-theme-card">
          <button
            type="button"
            onClick={() => setSubView("studio")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              subView === "studio" ? "bg-theme-accent text-white shadow-sm" : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Studio & Artboard</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("library")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              subView === "library" ? "bg-theme-accent text-white shadow-sm" : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Asset Library ({assets.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("distribution")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              subView === "distribution"
                ? "bg-theme-accent text-white shadow-sm"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Distribution Tracker ({pubLogsCount})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {canMutate && (
            <button
              type="button"
              onClick={resetStudioNew}
              className="px-3 py-1.5 rounded-xl border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Brief</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-3 py-1.5 rounded-xl border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === "error"
              ? "bg-rose-950/30 border-rose-500/40 text-rose-200"
              : notice.type === "success"
              ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
              : "bg-blue-950/30 border-blue-500/40 text-blue-200"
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

      {/* VIEW 1: STUDIO COMPOSER + LIVE ARTBOARD */}
      {subView === "studio" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: BRIEF, AI ASSIST, DIRECTION & COPY (7 cols) */}
          <div className="xl:col-span-7 space-y-5">
            {/* Step 1: Category, Campaign Series & Brief */}
            <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-main pb-3">
                <div>
                  <h4 className="text-sm font-bold text-theme-main">1. Campaign Objective & Topic</h4>
                  <p className="text-[11px] text-theme-muted">
                    Choose a marketing pillar from KeedoHub&apos;s 16 internal growth categories.
                  </p>
                </div>
                {editingAsset && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-blue-500/15 text-blue-400 border border-blue-500/30">
                    Editing: {editingAsset.status.replace("_", " ")}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                    Internal Asset Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    disabled={!canMutate}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Artist Pro Autumn Campaign"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                    Marketing Category ({categories.length})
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
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent disabled:opacity-60"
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
                    Campaign Collection / Series
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={collectionId}
                      disabled={!canMutate}
                      onChange={(e) => setCollectionId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent disabled:opacity-60"
                    >
                      <option value="">Unassigned Standalone</option>
                      {collections.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.name}
                        </option>
                      ))}
                    </select>
                    {canMutate && (
                      <button
                        type="button"
                        onClick={() => setShowCollectionModal((v) => !v)}
                        title="Create campaign collection"
                        className="px-2.5 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main cursor-pointer"
                      >
                        <FolderPlus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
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
                    placeholder="Artists, Agencies, or B2B Brands"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent disabled:opacity-60"
                  />
                </div>
              </div>

              {showCollectionModal && canMutate && (
                <form
                  onSubmit={handleCreateCollection}
                  className="p-3 rounded-xl border border-theme-main bg-theme-main/60 flex flex-col sm:flex-row gap-2 items-end"
                >
                  <div className="flex-1 w-full">
                    <label className="block text-[10px] font-semibold text-theme-muted uppercase mb-1">
                      New Series Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      placeholder="e.g. Phase 12 Launch Sprint"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                  <div className="w-full sm:w-40">
                    <label className="block text-[10px] font-semibold text-theme-muted uppercase mb-1">
                      Channels
                    </label>
                    <input
                      type="text"
                      value={newCollectionChannel}
                      onChange={(e) => setNewCollectionChannel(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer"
                  >
                    Create
                  </button>
                </form>
              )}

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                  Topic & Key Message
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={topic}
                    disabled={!canMutate}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Topic or announcement hook"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent disabled:opacity-60"
                  />
                  <input
                    type="text"
                    value={objective}
                    disabled={!canMutate}
                    onChange={(e) => setObjective(e.target.value)}
                    placeholder="Desired outcome / conversion goal"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent disabled:opacity-60"
                  />
                </div>
                <textarea
                  rows={2}
                  value={keyMessage}
                  disabled={!canMutate}
                  onChange={(e) => setKeyMessage(e.target.value)}
                  placeholder="Core value statement for the creative brief..."
                  className="mt-2 w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main focus:outline-none focus:border-theme-accent disabled:opacity-60"
                />
              </div>

              {canMutate && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleAiCompose()}
                    disabled={composing}
                    className="px-4 py-2 rounded-xl bg-theme-accent hover:opacity-95 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${composing ? "animate-spin" : ""}`} />
                    <span>{composing ? "Generating Direction…" : "AI / Editorial Compose + Multi-Channel Variants"}</span>
                  </button>
                  <span className="text-[11px] font-mono text-theme-muted">
                    Engine:{" "}
                    <strong className="text-theme-main">
                      {aiSource === "gemini"
                        ? "Gemini AI"
                        : aiSource === "editorial_engine"
                        ? "Editorial Engine"
                        : "Manual"}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            {/* Step 2: Copy & Social Pack */}
            <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
              <h4 className="text-sm font-bold text-theme-main border-b border-theme-main pb-3">
                2. Artwork Typography & Social Metadata
              </h4>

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
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs font-mono text-theme-main disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                    Call-to-Action Button
                  </label>
                  <input
                    type="text"
                    value={ctaLabel}
                    disabled={!canMutate}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                  Primary Headline
                </label>
                <input
                  type="text"
                  value={headline}
                  disabled={!canMutate}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs font-semibold text-theme-main disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                    Subheadline
                  </label>
                  <textarea
                    rows={2}
                    value={subheadline}
                    disabled={!canMutate}
                    onChange={(e) => setSubheadline(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                    Supporting Copy (Square & Portrait Formats)
                  </label>
                  <textarea
                    rows={2}
                    value={bodyCopy}
                    disabled={!canMutate}
                    onChange={(e) => setBodyCopy(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                  Social Post Caption & Hashtags
                </label>
                <textarea
                  rows={3}
                  value={caption}
                  disabled={!canMutate}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main disabled:opacity-60"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                  <input
                    type="text"
                    value={hashtagsText}
                    disabled={!canMutate}
                    onChange={(e) => setHashtagsText(e.target.value)}
                    placeholder="#KeedoHub, #CreativeOS"
                    className="w-full px-3 py-1.5 rounded-xl bg-theme-input border border-theme-main text-xs font-mono text-theme-main disabled:opacity-60"
                  />
                  <input
                    type="text"
                    value={altText}
                    disabled={!canMutate}
                    onChange={(e) => setAltText(e.target.value)}
                    placeholder="Accessibility Alt Text"
                    className="w-full px-3 py-1.5 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Variants Generated Switcher */}
              {variants.length > 0 && (
                <div className="pt-2 border-t border-theme-main space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                    Multi-Channel Format Variants ({variants.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            formatId === v.formatId
                              ? "border-theme-accent bg-theme-accent/15 text-theme-main"
                              : "border-theme-main bg-theme-main/50 text-theme-muted hover:text-theme-main"
                          }`}
                        >
                          {fMeta?.label || v.formatId}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Art Direction, Palette & Save/Review Workflow */}
            <div className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
              <h4 className="text-sm font-bold text-theme-main border-b border-theme-main pb-3">
                3. Art Direction & KeedoHub Color System
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                    Composition Architecture ({layouts.length})
                  </label>
                  <select
                    value={layoutId}
                    disabled={!canMutate}
                    onChange={(e) => setLayoutId(e.target.value as BrandRoomLayoutId)}
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main disabled:opacity-60"
                  >
                    {layouts.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label} — {l.mood}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-1">
                    KeedoHub Palette ({palettes.length})
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {palettes.map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        disabled={!canMutate}
                        onClick={() => setPaletteId(pal.id)}
                        title={pal.name}
                        className={`p-1.5 rounded-xl border flex items-center gap-1.5 text-left cursor-pointer transition-all ${
                          paletteId === pal.id
                            ? "border-theme-accent ring-1 ring-theme-accent/40 bg-theme-elevated"
                            : "border-theme-main bg-theme-main/50 hover:border-theme-accent/40"
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded shrink-0 border border-white/15"
                          style={{ backgroundColor: pal.background }}
                        />
                        <span
                          className="w-2.5 h-4 rounded shrink-0"
                          style={{ backgroundColor: pal.accent }}
                        />
                        <span className="text-[10px] truncate text-theme-main font-medium">
                          {pal.name.split(" ")[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {canMutate && (
                <div className="pt-2 border-t border-theme-main flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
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
                        Submit for Review
                      </button>
                    )}

                    {editingAsset && (editingAsset.status === "in_review" || editingAsset.status === "approved") && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(editingAsset.id, "draft")}
                        className="px-3 py-2 rounded-xl border border-theme-main bg-theme-elevated text-theme-main text-xs font-semibold cursor-pointer"
                      >
                        Return to Draft
                      </button>
                    )}

                    {editingAsset && (editingAsset.status === "draft" || editingAsset.status === "in_review") && (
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
                        className="px-3 py-2 rounded-xl border border-theme-main bg-theme-main/60 hover:bg-theme-elevated text-theme-main text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: FORMAT SELECTOR, LIVE ARTBOARD PREVIEW & EXPORTS (5 cols) */}
          <div className="xl:col-span-5 space-y-4 xl:sticky xl:top-20">
            <div className="rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-theme-main flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-theme-accent" />
                    <span>Live Artboard Preview</span>
                  </h4>
                  <p className="text-[11px] font-mono text-theme-muted">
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

              {/* Format Switcher */}
              <div>
                <select
                  aria-label="Target Output Format"
                  value={formatId}
                  onChange={(e) => setFormatId(e.target.value as BrandRoomFormatId)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs font-medium text-theme-main"
                >
                  {formats.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label} — {f.width}×{f.height}px ({f.channel})
                    </option>
                  ))}
                </select>
              </div>

              {/* Artboard Frame */}
              <div className="rounded-xl border border-theme-main bg-black/50 p-3 flex items-center justify-center overflow-hidden">
                <div className="w-full max-w-[400px] shadow-2xl rounded-lg overflow-hidden border border-white/10">
                  <BrandRoomArtboard
                    spec={{
                      eyebrow,
                      headline,
                      subheadline,
                      bodyCopy,
                      ctaLabel,
                      layoutId,
                      categoryLabel: currentCategoryMeta?.label,
                    }}
                    format={currentFormat}
                    palette={currentPalette}
                    showGuides={showGuides}
                  />
                </div>
              </div>

              {/* Production Exports Bar */}
              <div className="space-y-2 pt-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                  Export Production Asset
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                    <Download className="w-3.5 h-3.5 text-blue-400" />
                    <span>JPEG</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exportingFormat}
                    onClick={() => void handleExport("svg")}
                    className="px-2.5 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Layers className="w-3.5 h-3.5 text-purple-400" />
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
                </div>

                <button
                  type="button"
                  onClick={() => void handleExport("copy_pack")}
                  className="w-full px-3 py-2 rounded-xl border border-theme-main bg-theme-main/60 hover:bg-theme-elevated text-xs font-medium text-theme-main flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-theme-muted" />
                  <span>Copy Social Caption &amp; Hashtags</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: ASSET LIBRARY & APPROVAL WORKFLOW */}
      {subView === "library" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-theme-main bg-theme-card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Brand Room titles, headlines, or topics..."
              className="flex-1 px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
            />
            <div className="flex flex-wrap gap-2">
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="in_review">In Review</option>
                <option value="approved">Approved</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          {filteredAssets.length === 0 ? (
            <div className="rounded-2xl border border-theme-main bg-theme-card p-10 text-center space-y-2">
              <Layers className="w-7 h-7 mx-auto text-theme-muted" />
              <div className="text-sm font-semibold text-theme-main">No Brand Room assets match your filters</div>
              <p className="text-xs text-theme-muted">
                Compose artwork in Studio &amp; Artboard and save drafts to build KeedoHub&apos;s internal library.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAssets.map((asset) => {
                const catMeta = categories.find((c) => c.id === asset.category);
                const pal = palettes.find((p) => p.id === asset.paletteId) || currentPalette;
                const fmt = formats.find((f) => f.id === asset.formatId) || currentFormat;
                return (
                  <div
                    key={asset.id}
                    className="rounded-2xl border border-theme-main bg-theme-card overflow-hidden flex flex-col justify-between"
                  >
                    <div className="p-3 bg-black/40 border-b border-theme-main aspect-[16/10] flex items-center justify-center overflow-hidden">
                      <div className="w-40 max-h-full rounded overflow-hidden shadow-md">
                        <BrandRoomArtboard
                          spec={{
                            eyebrow: asset.eyebrow,
                            headline: asset.headline,
                            subheadline: asset.subheadline,
                            bodyCopy: asset.bodyCopy,
                            ctaLabel: asset.ctaLabel,
                            layoutId: asset.layoutId,
                            categoryLabel: catMeta?.label,
                          }}
                          format={fmt}
                          palette={pal}
                        />
                      </div>
                    </div>

                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase text-theme-muted truncate">
                            {catMeta?.label || asset.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                              asset.status === "approved"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : asset.status === "in_review"
                                ? "bg-amber-500/15 text-amber-400"
                                : asset.status === "archived"
                                ? "bg-zinc-500/15 text-zinc-400"
                                : "bg-blue-500/15 text-blue-400"
                            }`}
                          >
                            {asset.status.replace("_", " ")}
                          </span>
                        </div>

                        <h5 className="text-sm font-bold text-theme-main line-clamp-1">{asset.title}</h5>
                        <p className="text-xs text-theme-muted line-clamp-2">{asset.headline}</p>

                        <div className="text-[10px] font-mono text-theme-muted pt-1 flex items-center justify-between">
                          <span>{fmt.label}</span>
                          <span>{asset.exportHistory?.length || 0} exports · {asset.publicationLog?.length || 0} posts</span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-theme-main flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => loadAssetIntoStudio(asset)}
                          className="px-3 py-1.5 rounded-lg bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main cursor-pointer"
                        >
                          Open in Studio
                        </button>

                        {canMutate && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDuplicateAsset(asset)}
                              title="Duplicate Asset"
                              className="p-1.5 rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {asset.status === "draft" && (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(asset.id, "in_review")}
                                title="Submit for Review"
                                className="p-1.5 rounded-lg border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 cursor-pointer"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                            )}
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
                            {asset.status !== "archived" && (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(asset.id, "archived")}
                                title="Archive"
                                className="p-1.5 rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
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

      {/* VIEW 3: HONEST MANUAL DISTRIBUTION & PUBLICATION TRACKER */}
      {subView === "distribution" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="space-y-1 border-b border-theme-main pb-3">
              <h4 className="text-sm font-bold text-theme-main">Log Channel Schedule or Publication</h4>
              <p className="text-xs text-theme-muted">
                Direct social auto-publishing requires external channel OAuth tokens (currently disconnected). Export your asset above and record live URLs or scheduled slots here.
              </p>
            </div>

            {assets.length === 0 ? (
              <p className="text-xs text-theme-muted">Save at least one Brand Room asset before logging distribution.</p>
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
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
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
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
                    >
                      <option value="Instagram">Instagram</option>
                      <option value="Instagram Stories">Instagram Stories</option>
                      <option value="X / Twitter">X / Twitter</option>
                      <option value="LinkedIn">LinkedIn</option>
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
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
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
                      className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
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
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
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
                    placeholder="Optional UTM tag or campaign notes"
                    className="w-full px-3 py-2 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main"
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

          <div className="lg:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
            <h4 className="text-sm font-bold text-theme-main border-b border-theme-main pb-3">
              Recorded Publications &amp; Exports
            </h4>
            {assets.every((a) => !a.publicationLog?.length && !a.exportHistory?.length) ? (
              <p className="text-xs text-theme-muted py-6 text-center">
                No exports or manual social posts logged yet.
              </p>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {assets
                  .filter((a) => (a.publicationLog?.length || 0) > 0 || (a.exportHistory?.length || 0) > 0)
                  .map((a) => (
                    <div
                      key={a.id}
                      className="p-3.5 rounded-xl border border-theme-main bg-theme-main/40 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-theme-main">{a.title}</span>
                        <span className="text-[10px] font-mono text-theme-muted">
                          {a.exportHistory?.length || 0} exports · {a.publicationLog?.length || 0} channel logs
                        </span>
                      </div>
                      {(a.publicationLog || []).map((entry) => (
                        <div
                          key={entry.id}
                          className="text-[11px] flex flex-wrap items-center justify-between gap-2 py-1 border-t border-theme-main/60"
                        >
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono text-[10px]">
                              {entry.platform}
                            </span>
                            <span className="text-theme-muted">{entry.status.replace("_", " ")}</span>
                            {entry.notes && <span className="text-theme-muted">— {entry.notes}</span>}
                          </div>
                          {entry.publishedUrl && (
                            <a
                              href={entry.publishedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-theme-accent hover:underline flex items-center gap-1"
                            >
                              <span>Open Post</span>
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
      )}
    </div>
  );
};
