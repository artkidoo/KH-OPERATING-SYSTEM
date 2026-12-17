import React, { useMemo, useState } from "react";
import {
  FolderKanban,
  LayoutGrid,
  Lightbulb,
  Layers,
  Plus,
  Search,
  Share2,
  Download,
  CheckCircle2,
  Trash2,
  Wand2,
  Bookmark,
  Star,
  Copy,
  Check,
  Sparkles,
  Calendar,
  Film,
  ArrowLeft,
  ChevronRight,
} from "lucide-react";
import {
  BrandRoomAsset,
  BrandRoomAssetStatus,
  BrandRoomBrandKit,
  BrandRoomCategoryId,
  BrandRoomCategoryMeta,
  BrandRoomCollection,
  BrandRoomContentIdea,
  BrandRoomCuratedPillarId,
  BrandRoomCuratedPillarMeta,
  BrandRoomFormatId,
  BrandRoomFormatMeta,
  BrandRoomIdeaRecord,
  BrandRoomIdeaStatus,
  BrandRoomIllustrationMeta,
  BrandRoomLayoutMeta,
  BrandRoomMemoryDiagnostics,
  BrandRoomPaletteMeta,
  BrandRoomSeriesMeta,
  BrandRoomSimilarityWarning,
} from "../../../types";
import { BrandRoomArtboard } from "../brandRoomRenderer";
import { renderVectorIllustrationJsx } from "../brandRoomIllustrations";

type LibrarySegment = "assets" | "collections" | "ideas" | "resources";

type GeneratedIdeaItem = BrandRoomContentIdea & {
  pillar?: string;
  problemSolved?: string;
  culturalContext?: string;
  similarityScore?: number;
  similarityWarnings?: BrandRoomSimilarityWarning[];
  source?: string;
};

interface BrandRoomLibraryResourcesProps {
  collections: BrandRoomCollection[];
  assets: BrandRoomAsset[];
  categories: BrandRoomCategoryMeta[];
  curatedPillars: BrandRoomCuratedPillarMeta[];
  formats: BrandRoomFormatMeta[];
  layouts: BrandRoomLayoutMeta[];
  illustrations: BrandRoomIllustrationMeta[];
  seriesList: BrandRoomSeriesMeta[];
  palettes: BrandRoomPaletteMeta[];
  brandKit: BrandRoomBrandKit;
  savedIdeas: BrandRoomIdeaRecord[];
  ideas: GeneratedIdeaItem[];
  memoryDiagnostics: BrandRoomMemoryDiagnostics | null;
  canMutate: boolean;
  generatingIdeas: boolean;
  savingIdeaId: string | null;
  exportingFormat: string | null;
  copiedId: string | null;
  onGenerateIdeas: (params: {
    category?: BrandRoomCategoryId | "";
    seriesId?: string;
    audience?: string;
    formatId?: BrandRoomFormatId | "";
    mode: "combinatorial" | "curated_library";
    bumpSeed: boolean;
  }) => Promise<void>;
  onSaveIdeaToBank: (idea: BrandRoomContentIdea) => Promise<void>;
  onQuickSaveIdeaDraft: (idea: BrandRoomContentIdea) => Promise<void>;
  onUpdateSavedIdea: (
    ideaId: string,
    patch: { status?: BrandRoomIdeaStatus; isFavorite?: boolean; isPinned?: boolean }
  ) => Promise<void>;
  onDeleteSavedIdea: (ideaId: string) => Promise<void>;
  onCopyCaptionPack: (id: string, headline: string, caption: string, hashtags: string) => Promise<void>;
  onOpenAssetInStudio: (asset: BrandRoomAsset) => void;
  onOpenIdeaInStudio: (idea: BrandRoomContentIdea) => void;
  onNewVisualInStudio: (collectionId?: string, category?: BrandRoomCategoryId, illustrationId?: string) => void;
  onOpenIllustrationInMotion: (illustrationId: string) => void;
  onOpenShareModal: (asset: BrandRoomAsset) => void;
  onQuickExportPng: (asset: BrandRoomAsset) => Promise<void>;
  onUpdateAssetStatus: (assetId: string, status: BrandRoomAssetStatus) => Promise<void>;
  onDeleteAsset: (asset: BrandRoomAsset) => Promise<void>;
  onCreateCollection: (payload: {
    name: string;
    category: BrandRoomCategoryId;
    description?: string;
    targetChannel?: string;
  }) => Promise<boolean>;
  onDeleteCollection?: (collectionId: string) => Promise<void>;
  onScheduleAssetInPlanner: (asset: BrandRoomAsset) => void;
}

export const BrandRoomLibraryResources: React.FC<BrandRoomLibraryResourcesProps> = ({
  collections,
  assets,
  categories,
  curatedPillars,
  formats,
  layouts,
  illustrations,
  seriesList,
  palettes,
  brandKit,
  savedIdeas,
  ideas,
  memoryDiagnostics,
  canMutate,
  generatingIdeas,
  savingIdeaId,
  exportingFormat,
  copiedId,
  onGenerateIdeas,
  onSaveIdeaToBank,
  onQuickSaveIdeaDraft,
  onUpdateSavedIdea,
  onDeleteSavedIdea,
  onCopyCaptionPack,
  onOpenAssetInStudio,
  onOpenIdeaInStudio,
  onNewVisualInStudio,
  onOpenIllustrationInMotion,
  onOpenShareModal,
  onQuickExportPng,
  onUpdateAssetStatus,
  onDeleteAsset,
  onCreateCollection,
  onDeleteCollection,
  onScheduleAssetInPlanner,
}) => {
  const [segment, setSegment] = useState<LibrarySegment>("assets");

  // Asset filters
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCollectionId, setFilterCollectionId] = useState<string>("all");
  const [filterPillarId, setFilterPillarId] = useState<BrandRoomCuratedPillarId | "all">("all");
  const [filterFormatId, setFilterFormatId] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Collection quick form
  const [showNewColForm, setShowNewColForm] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColCategory, setNewColCategory] = useState<BrandRoomCategoryId>("platform_awareness");
  const [newColChannel, setNewColChannel] = useState("Instagram, LinkedIn & X");
  const [newColDesc, setNewColDesc] = useState("");

  // Idea controls
  const [ideaMode, setIdeaMode] = useState<"combinatorial" | "curated_library">("combinatorial");
  const [ideaPillarFilter, setIdeaPillarFilter] = useState<BrandRoomCuratedPillarId | "">("");
  const [ideaSeriesId, setIdeaSeriesId] = useState("");
  const [ideaAudience, setIdeaAudience] = useState("All Audiences");
  const [ideaFormatId, setIdeaFormatId] = useState<BrandRoomFormatId | "">("");
  const [savedIdeaStatusFilter, setSavedIdeaStatusFilter] = useState("all");
  const [savedIdeaFavoritesOnly, setSavedIdeaFavoritesOnly] = useState(false);

  const fallbackFormat = formats[0];
  const fallbackPalette = palettes[0];
  const activeCollection = collections.find((c) => c.id === filterCollectionId) || null;

  const filteredAssets = useMemo(() => {
    const activePillar = curatedPillars.find((p) => p.id === filterPillarId);
    return assets.filter((a) => {
      if (filterCollectionId !== "all" && a.collectionId !== filterCollectionId) return false;
      if (activePillar && !activePillar.categoryIds.includes(a.category)) return false;
      if (filterFormatId !== "all" && a.formatId !== filterFormatId) return false;
      if (filterStatus !== "all" && a.status !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${a.title} ${a.headline} ${a.topic} ${a.seriesTitle || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, collections, curatedPillars, filterCollectionId, filterPillarId, filterFormatId, filterStatus, searchQuery]);

  const handleIdeaBatch = (bumpSeed: boolean, overridePillarId?: BrandRoomCuratedPillarId | "") => {
    const targetPillarId = overridePillarId !== undefined ? overridePillarId : ideaPillarFilter;
    const pillarMeta = curatedPillars.find((p) => p.id === targetPillarId);
    const cat = pillarMeta?.categoryIds[0] || "";
    void onGenerateIdeas({
      category: cat as BrandRoomCategoryId | "",
      seriesId: ideaSeriesId,
      audience: ideaAudience,
      formatId: ideaFormatId,
      mode: ideaMode,
      bumpSeed,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Clean Frosted OS Segmented Switcher */}
      <div className="border-b border-[var(--bento-border)] pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-color)] font-bold">
            <Layers className="w-3.5 h-3.5" />
            <span>Creative Library &amp; Curated Resources</span>
          </div>
          <h4 className="text-lg sm:text-xl font-bold tracking-tight text-theme-main">
            Visual Archive, Campaign Collections, Curated Pillars &amp; Vectors
          </h4>
          <p className="text-xs text-theme-muted max-w-2xl">
            Deduplicated across {curatedPillars.length} core creative pillars. Browse approved campaign deliverables, generate fresh concepts, or launch geometric vector kits directly into Studio or Motion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 p-0.5 backdrop-blur-md shrink-0">
          {(
            [
              { id: "assets", label: `Visuals (${assets.length})` },
              { id: "collections", label: `Collections (${collections.length})` },
              { id: "ideas", label: `Curated Pillars & Ideas (${savedIdeas.length})` },
              { id: "resources", label: `Vector Kits (${illustrations.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSegment(tab.id);
                if (tab.id === "ideas" && ideas.length === 0 && !generatingIdeas) {
                  handleIdeaBatch(false);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                segment === tab.id
                  ? "bg-[var(--accent-color)] text-white"
                  : "text-theme-muted hover:text-theme-main"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SEGMENT 1: VISUAL ASSETS LIBRARY */}
      {segment === "assets" && (
        <div className="space-y-4">
          {activeCollection && (
            <div className="workspace-os-glass px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setFilterCollectionId("all");
                    setSegment("collections");
                  }}
                  className="text-theme-muted hover:text-theme-main flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Collections</span>
                </button>
                <span className="text-theme-muted">/</span>
                <span className="font-bold text-theme-main">{activeCollection.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setFilterCollectionId("all")}
                className="text-xs text-[var(--accent-color)] font-semibold hover:underline cursor-pointer"
              >
                Show All Visuals
              </button>
            </div>
          )}

          {/* Clean Single-Row Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="lg:col-span-4 relative">
              <Search className="w-3.5 h-3.5 text-theme-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, headline, series..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
            </div>
            <select
              value={filterPillarId}
              onChange={(e) => setFilterPillarId(e.target.value as BrandRoomCuratedPillarId | "all")}
              className="lg:col-span-3 px-2.5 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
            >
              <option value="all">All Curated Pillars ({curatedPillars.length})</option>
              {curatedPillars.map((pil) => (
                <option key={pil.id} value={pil.id}>
                  {pil.label}
                </option>
              ))}
            </select>
            <select
              value={filterCollectionId}
              onChange={(e) => setFilterCollectionId(e.target.value)}
              className="lg:col-span-2 px-2.5 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
            >
              <option value="all">All Collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={filterFormatId}
              onChange={(e) => setFilterFormatId(e.target.value)}
              className="lg:col-span-2 px-2.5 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
            >
              <option value="all">All Formats</option>
              {formats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.aspectRatio} · {f.channel}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="lg:col-span-1 px-2 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
            >
              <option value="all">Status</option>
              <option value="draft">Draft</option>
              <option value="in_review">Review</option>
              <option value="approved">Approved</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          {filteredAssets.length === 0 ? (
            <div className="workspace-os-stage p-10 text-center space-y-3">
              <LayoutGrid className="w-7 h-7 mx-auto text-theme-muted" />
              <div className="text-sm font-semibold text-theme-main">
                {assets.length === 0
                  ? "Your Studio archive is ready for its first artwork."
                  : "No visuals match these filters."}
              </div>
              {canMutate && (
                <button
                  type="button"
                  onClick={() => onNewVisualInStudio()}
                  className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-opacity"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Visual in Studio</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAssets.map((asset) => {
                const catMeta = categories.find((c) => c.id === asset.category);
                const pal = palettes.find((p) => p.id === asset.paletteId) || fallbackPalette;
                const fmt = formats.find((f) => f.id === asset.formatId) || fallbackFormat;
                const layoutMeta = layouts.find((l) => l.id === asset.layoutId);
                return (
                  <div
                    key={asset.id}
                    className="workspace-os-glass flex flex-col justify-between overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenAssetInStudio(asset)}
                      className="p-4 bg-bento-grid border-b border-[var(--bento-border)] aspect-[16/10] flex items-center justify-center overflow-hidden cursor-pointer group w-full"
                    >
                      <div className="w-40 shadow-xl rounded overflow-hidden border border-[var(--bento-border)] group-hover:scale-[1.02] transition-transform">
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
                    </button>

                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="text-theme-muted truncate">
                            {fmt?.aspectRatio} · {layoutMeta?.label || asset.layoutId}
                          </span>
                          <span
                            className={`uppercase font-bold ${
                              asset.status === "approved"
                                ? "text-emerald-500"
                                : asset.status === "in_review"
                                ? "text-amber-500"
                                : "text-theme-muted"
                            }`}
                          >
                            {asset.status.replace("_", " ")}
                          </span>
                        </div>
                        <h5 className="text-sm font-bold text-theme-main line-clamp-1">
                          {asset.title}
                        </h5>
                        <p className="text-xs text-theme-muted line-clamp-2">{asset.headline}</p>
                      </div>

                      <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenAssetInStudio(asset)}
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-semibold cursor-pointer transition-opacity"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenShareModal(asset)}
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-medium text-theme-main cursor-pointer flex items-center gap-1 transition-colors"
                          >
                            <Share2 className="w-3 h-3 text-[var(--accent-color)]" />
                            <span>Share</span>
                          </button>
                          <button
                            type="button"
                            disabled={exportingFormat === `${asset.id}-png`}
                            onClick={() => void onQuickExportPng(asset)}
                            className="px-2 py-1.5 rounded-lg border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs text-theme-main cursor-pointer flex items-center gap-1 transition-colors"
                          >
                            <Download className="w-3 h-3" />
                            <span>PNG</span>
                          </button>
                          {canMutate && (
                            <button
                              type="button"
                              onClick={() => onScheduleAssetInPlanner(asset)}
                              title="Add to Content Planner"
                              className="p-1.5 rounded-lg border border-[var(--bento-border)] text-theme-muted hover:text-theme-main cursor-pointer transition-colors"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {canMutate && (
                          <div className="flex items-center gap-1">
                            {asset.status !== "approved" && asset.status !== "archived" && (
                              <button
                                type="button"
                                onClick={() => void onUpdateAssetStatus(asset.id, "approved")}
                                title="Approve asset"
                                className="p-1.5 rounded-lg border border-emerald-500/35 text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void onDeleteAsset(asset)}
                              title="Delete asset"
                              className="p-1.5 rounded-lg border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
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

      {/* SEGMENT 2: CAMPAIGN COLLECTIONS */}
      {segment === "collections" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-theme-muted">
              Organize campaign deliverables cleanly by narrative series or quarterly launch sprint.
            </p>
            {canMutate && (
              <button
                type="button"
                onClick={() => setShowNewColForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showNewColForm ? "Close" : "New Collection"}</span>
              </button>
            )}
          </div>

          {showNewColForm && canMutate && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newColName.trim()) return;
                const ok = await onCreateCollection({
                  name: newColName.trim(),
                  category: newColCategory,
                  targetChannel: newColChannel.trim() || undefined,
                  description: newColDesc.trim() || undefined,
                });
                if (ok) {
                  setNewColName("");
                  setNewColDesc("");
                  setShowNewColForm(false);
                }
              }}
              className="workspace-os-glass p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-3">
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Collection Name
                </label>
                <input
                  type="text"
                  required
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="e.g. Q2 Product Launch"
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Pillar Category
                </label>
                <select
                  value={newColCategory}
                  onChange={(e) => setNewColCategory(e.target.value as BrandRoomCategoryId)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Channels
                </label>
                <input
                  type="text"
                  value={newColChannel}
                  onChange={(e) => setNewColChannel(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  placeholder="Campaign scope..."
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold cursor-pointer transition-opacity"
                >
                  Create Series
                </button>
              </div>
            </form>
          )}

          {collections.length === 0 ? (
            <div className="workspace-os-stage p-10 text-center space-y-2">
              <FolderKanban className="w-7 h-7 mx-auto text-theme-muted" />
              <div className="text-sm font-semibold text-theme-main">No campaign collections created yet</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {collections.map((col) => {
                const colAssets = assets.filter((a) => a.collectionId === col.id);
                const colCat = categories.find((c) => c.id === col.category);
                return (
                  <div
                    key={col.id}
                    className="workspace-os-glass p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono text-theme-muted">
                        <span className="text-[var(--accent-color)] font-bold uppercase">
                          {colCat?.label || col.category}
                        </span>
                        <span className="tabular-nums">{colAssets.length} visuals</span>
                      </div>
                      <h5 className="text-base font-bold text-theme-main">{col.name}</h5>
                      <p className="text-xs text-theme-muted line-clamp-2">
                        {col.description || "Curated campaign series."}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFilterCollectionId(col.id);
                          setSegment("assets");
                        }}
                        className="px-3 py-1.5 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-semibold text-theme-main flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>Open Archive</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex items-center gap-1.5">
                        {canMutate && (
                          <button
                            type="button"
                            onClick={() => onNewVisualInStudio(col.id, col.category)}
                            className="px-2.5 py-1.5 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-semibold cursor-pointer flex items-center gap-1 transition-opacity"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Visual</span>
                          </button>
                        )}
                        {canMutate && onDeleteCollection && (
                          <button
                            type="button"
                            onClick={() => void onDeleteCollection(col.id)}
                            title="Delete collection"
                            className="p-1.5 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* SEGMENT 3: CURATED PILLARS & IDEA GENERATOR */}
      {segment === "ideas" && (
        <div className="space-y-6">
          {/* Deduplicated 6 Curated Resource Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {curatedPillars.map((pillar) => {
              const selected = ideaPillarFilter === pillar.id;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => {
                    const next = selected ? "" : pillar.id;
                    setIdeaPillarFilter(next);
                    handleIdeaBatch(false, next);
                  }}
                  className={`workspace-os-glass p-4 text-left cursor-pointer space-y-1.5 ${
                    selected
                      ? "!border-[var(--accent-color)]/70 !bg-[var(--accent-color)]/[0.07]"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className={selected ? "text-[var(--accent-color)] font-bold uppercase" : "text-theme-muted uppercase"}>
                      Curated Pillar
                    </span>
                    <span className="tabular-nums text-theme-muted">
                      {pillar.categoryIds.length} {pillar.categoryIds.length === 1 ? "category" : "categories"}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-theme-main">{pillar.label}</div>
                  <p className="text-xs text-theme-muted line-clamp-2">{pillar.description}</p>
                </button>
              );
            })}
          </div>

          {/* Idea Generator Bar */}
          <div className="workspace-os-glass p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h5 className="text-sm font-bold text-theme-main flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-[var(--accent-color)]" />
                  <span>Idea &amp; Campaign Direction Engine</span>
                </h5>
                {memoryDiagnostics && (
                  <p className="text-[11px] font-mono text-theme-muted tabular-nums">
                    Saved Idea Bank: {memoryDiagnostics.totalSavedIdeas} · Headline Freshness Index{" "}
                    <strong className="text-emerald-500">{memoryDiagnostics.freshnessPercent}%</strong>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-[var(--bento-border)] bg-theme-card/30 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIdeaMode("combinatorial");
                      void onGenerateIdeas({
                        category:
                          (curatedPillars.find((p) => p.id === ideaPillarFilter)?.categoryIds[0] as BrandRoomCategoryId) || "",
                        seriesId: ideaSeriesId,
                        audience: ideaAudience,
                        formatId: ideaFormatId,
                        mode: "combinatorial",
                        bumpSeed: false,
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      ideaMode === "combinatorial" ? "bg-[var(--accent-color)] text-white" : "text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    Matrix Engine
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdeaMode("curated_library");
                      void onGenerateIdeas({
                        category:
                          (curatedPillars.find((p) => p.id === ideaPillarFilter)?.categoryIds[0] as BrandRoomCategoryId) || "",
                        seriesId: ideaSeriesId,
                        audience: ideaAudience,
                        formatId: ideaFormatId,
                        mode: "curated_library",
                        bumpSeed: false,
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      ideaMode === "curated_library" ? "bg-[var(--accent-color)] text-white" : "text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    Curated Library
                  </button>
                </div>

                <button
                  type="button"
                  disabled={generatingIdeas}
                  onClick={() => handleIdeaBatch(true)}
                  className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-opacity"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${generatingIdeas ? "animate-spin" : ""}`} />
                  <span>{generatingIdeas ? "Generating…" : "Generate Batch"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={ideaSeriesId}
                onChange={(e) => setIdeaSeriesId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              >
                <option value="">All Editorial Series ({seriesList.length})</option>
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.cadence})
                  </option>
                ))}
              </select>
              <select
                value={ideaAudience}
                onChange={(e) => setIdeaAudience(e.target.value)}
                className="px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              >
                <option value="All Audiences">Audience: All</option>
                <option value="Artists">Audience: Artists</option>
                <option value="Brands & Businesses">Audience: Brands &amp; Businesses</option>
              </select>
              <select
                value={ideaFormatId}
                onChange={(e) => setIdeaFormatId(e.target.value as BrandRoomFormatId | "")}
                className="px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              >
                <option value="">All Formats</option>
                {formats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Generated Idea Concepts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ideas.map((idea) => {
              const catMeta = categories.find((c) => c.id === idea.category);
              const fmtMeta = formats.find((f) => f.id === idea.formatId) || fallbackFormat;
              const palMeta = palettes.find((p) => p.id === idea.paletteId) || fallbackPalette;
              return (
                <div
                  key={idea.id}
                  className="workspace-os-glass p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-24 shrink-0 rounded-lg border border-[var(--bento-border)] overflow-hidden">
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
                      <div className="text-[10px] font-mono text-theme-muted flex flex-wrap items-center gap-1.5">
                        <span className="text-[var(--accent-color)] font-bold">{idea.seriesTitle}</span>
                        <span>·</span>
                        <span>{fmtMeta?.aspectRatio}</span>
                      </div>
                      <h6 className="text-sm font-bold text-theme-main leading-snug">{idea.title}</h6>
                      <p className="text-xs text-theme-muted line-clamp-2">{idea.headline}</p>
                      {(idea.similarityWarnings?.length || 0) > 0 && (
                        <div className="text-[10px] font-mono text-amber-500 tabular-nums">
                          {Math.round((idea.similarityScore || 0) * 100)}% overlap with existing headline
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenIdeaInStudio(idea)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-semibold cursor-pointer flex items-center gap-1 transition-opacity"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>Open in Studio</span>
                      </button>
                      {canMutate && (
                        <>
                          <button
                            type="button"
                            disabled={savingIdeaId === idea.id}
                            onClick={() => void onSaveIdeaToBank(idea)}
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-theme-card/30 text-xs font-medium text-theme-main cursor-pointer flex items-center gap-1"
                          >
                            <Bookmark className="w-3 h-3 text-amber-500" />
                            <span>Save Idea</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onQuickSaveIdeaDraft(idea)}
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs text-theme-muted hover:text-theme-main cursor-pointer"
                          >
                            Save Draft
                          </button>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void onCopyCaptionPack(
                          idea.id,
                          idea.headline,
                          idea.caption,
                          idea.hashtags.join(" ")
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs text-theme-muted hover:text-theme-main cursor-pointer flex items-center gap-1"
                    >
                      {copiedId === idea.id ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Saved Idea Bank */}
          <div className="workspace-os-glass p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <h5 className="text-sm font-bold text-theme-main flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-amber-500" />
                <span>Saved Idea Bank ({savedIdeas.length})</span>
              </h5>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSavedIdeaFavoritesOnly((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer flex items-center gap-1 transition-colors ${
                    savedIdeaFavoritesOnly
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-500"
                      : "border-[var(--bento-border)] text-theme-muted hover:text-theme-main"
                  }`}
                >
                  <Star className="w-3 h-3" />
                  <span>Favorites</span>
                </button>
                <select
                  value={savedIdeaStatusFilter}
                  onChange={(e) => setSavedIdeaStatusFilter(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                </select>
              </div>
            </div>

            {savedIdeas.length === 0 ? (
              <p className="text-xs text-theme-muted py-4 text-center">
                Save generated ideas above to track them from rough concept to finished production.
              </p>
            ) : (
              <div className="divide-y divide-[var(--bento-border)]">
                {savedIdeas
                  .filter((it) => {
                    if (savedIdeaFavoritesOnly && !it.isFavorite) return false;
                    if (savedIdeaStatusFilter !== "all" && it.status !== savedIdeaStatusFilter) return false;
                    return true;
                  })
                  .map((saved) => (
                    <div
                      key={saved.id}
                      className="workspace-os-row py-3 px-2 -mx-2 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[10px] font-mono text-theme-muted flex items-center gap-2">
                          <span className="text-[var(--accent-color)] font-bold uppercase">{saved.status}</span>
                          <span>·</span>
                          <span>{saved.pillar || saved.seriesTitle}</span>
                        </div>
                        <div className="text-xs font-bold text-theme-main truncate">{saved.title}</div>
                        <div className="text-[11px] text-theme-muted line-clamp-1">{saved.headline}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {canMutate && (
                          <>
                            <button
                              type="button"
                              onClick={() => void onUpdateSavedIdea(saved.id, { isFavorite: !saved.isFavorite })}
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                saved.isFavorite
                                  ? "border-amber-500/50 text-amber-500"
                                  : "border-[var(--bento-border)] text-theme-muted"
                              }`}
                            >
                              <Star className="w-3.5 h-3.5" />
                            </button>
                            <select
                              value={saved.status}
                              onChange={(e) =>
                                void onUpdateSavedIdea(saved.id, {
                                  status: e.target.value as BrandRoomIdeaStatus,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                            >
                              <option value="idea">Idea</option>
                              <option value="brief">Brief</option>
                              <option value="draft">Draft</option>
                              <option value="artwork">Artwork</option>
                              <option value="review">Review</option>
                              <option value="approved">Approved</option>
                              <option value="scheduled">Scheduled</option>
                              <option value="published">Published</option>
                            </select>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenIdeaInStudio(saved)}
                          className="px-2.5 py-1 rounded-lg bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-semibold cursor-pointer"
                        >
                          Open in Studio
                        </button>
                        {canMutate && (
                          <button
                            type="button"
                            onClick={() => void onDeleteSavedIdea(saved.id)}
                            className="p-1.5 rounded-lg border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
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

      {/* SEGMENT 4: EDITORIAL VECTOR ILLUSTRATIONS & CURATED VISUAL RESOURCES */}
      {segment === "resources" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {illustrations.map((il) => (
            <div
              key={il.id}
              className="workspace-os-glass flex flex-col justify-between overflow-hidden"
            >
              <div className="aspect-[16/10] bg-bento-grid border-b border-[var(--bento-border)] p-4 flex items-center justify-center">
                <svg viewBox="0 0 600 460" className="w-full h-full">
                  {renderVectorIllustrationJsx(il.id, {
                    accent: "var(--accent-color)",
                    ink: "var(--bento-text)",
                    muted: "var(--bento-muted)",
                    surface: "var(--bento-card)",
                    background: "transparent",
                  })}
                </svg>
              </div>
              <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent-color)] font-bold">
                    {il.subject}
                  </div>
                  <h6 className="text-sm font-bold text-theme-main">{il.label}</h6>
                  <p className="text-xs text-theme-muted line-clamp-2">{il.description}</p>
                </div>
                <div className="pt-2 border-t border-[var(--bento-border)] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNewVisualInStudio(undefined, undefined, il.id)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-opacity"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Use in Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenIllustrationInMotion(il.id)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-semibold text-theme-main flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Film className="w-3 h-3 text-[var(--accent-color)]" />
                    <span>Animate</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
