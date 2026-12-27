import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Crown,
  Download,
  Layers,
  Lock,
  MessageSquareQuote,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import type {
  ArtistContentStudioAspectRatio,
  ArtistContentStudioCollectionId,
  ArtistContentStudioCollectionMeta,
  ArtistContentStudioSavedItem,
  ArtistContentStudioTemplate,
  ArtistContentStudioThemeMode,
} from "../../types";
import { BrandLogoPreloader } from "../skeletons/ModuleSkeletons";
import { AttentionBeacon } from "./AttentionBeacon";
import { CoverArtBrainPanel } from "./CoverArtBrainPanel";
import { MotionLyricsBrainPanel } from "./MotionLyricsBrainPanel";
import { ArtistContentPlannerPanel } from "./ArtistContentPlannerPanel";
import { ArtistContentProducerPanel } from "./ArtistContentProducerPanel";
import { ArtistMyContentLibraryPanel } from "./ArtistMyContentLibraryPanel";

type StudioTemplateItem = ArtistContentStudioTemplate & {
  unlocked: boolean;
  accessState: "available" | "upgrade_required" | "locked_admin_approval";
  accessReason: string;
};

type StudioMode = "planner" | "producer" | "library" | "collections" | "saved" | "captions" | "cover-brain" | "motion-lyrics";

const RATIO_OPTIONS: Array<{
  id: ArtistContentStudioAspectRatio;
  label: string;
  dims: string;
  aspectClass: string;
  locked: boolean;
}> = [
  { id: "1:1", label: "1:1", dims: "1080×1080", aspectClass: "aspect-square", locked: false },
  { id: "4:5", label: "4:5", dims: "1080×1350", aspectClass: "aspect-[4/5]", locked: true },
  { id: "9:16", label: "9:16", dims: "1080×1920", aspectClass: "aspect-[9/16]", locked: true },
];

const THEME_OPTIONS: Array<{ id: ArtistContentStudioThemeMode; label: string }> = [
  { id: "dna", label: "Artist DNA" },
  { id: "obsidian", label: "Obsidian" },
  { id: "ivory", label: "Editorial Ivory" },
];

const ACCENT_SWATCHES = ["#FF1E1E", "#E5B96F", "#2DD4BF", "#F4EFE6", "#A78BFA", "#38BDF8"];

export function ArtistContentStudioView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { artistDNA } = useWorkspace();
  const workspaceId = activeWorkspace?.id;

  const [mode, setMode] = useState<StudioMode>("planner");
  const [plannerActiveSlots, setPlannerActiveSlots] = useState<number>(0);
  const [producerPendingCount, setProducerPendingCount] = useState<number>(0);
  const [myContentCount, setMyContentCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [effectiveTier, setEffectiveTier] = useState<"free" | "pro" | "premier">("free");
  const [isDemoStudio, setIsDemoStudio] = useState(false);
  const [monthlySaves, setMonthlySaves] = useState<{ used: number; limit: number } | null>(null);
  const [studioMeta, setStudioMeta] = useState<{
    studioApproved: boolean;
    availableCount: number;
    upgradeCount: number;
    lockedCount: number;
  } | null>(null);
  const [artistPalette, setArtistPalette] = useState<{
    artistName: string;
    genre: string;
    primaryHex: string;
    accentHex: string;
    secondaryHex: string;
    bgHex: string;
  } | null>(null);

  const [collections, setCollections] = useState<ArtistContentStudioCollectionMeta[]>([]);
  const [templates, setTemplates] = useState<StudioTemplateItem[]>([]);
  const [savedItems, setSavedItems] = useState<ArtistContentStudioSavedItem[]>([]);

  const [collectionFilter, setCollectionFilter] = useState<ArtistContentStudioCollectionId>("artist_identity");
  const [copiedVaultKey, setCopiedVaultKey] = useState<string | null>(null);

  // Live thumbnail blob cache for gallery cards (authenticated POST renders)
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [thumbErrors, setThumbErrors] = useState<Record<string, boolean>>({});
  const thumbUrlsRef = useRef<Record<string, string>>({});
  const thumbRequestedRef = useRef<Set<string>>(new Set());

  // Interactive Studio Canvas Modal
  const [activeTemplate, setActiveTemplate] = useState<StudioTemplateItem | null>(null);
  const [canvasRatio, setCanvasRatio] = useState<ArtistContentStudioAspectRatio>("1:1");
  const [canvasTheme, setCanvasTheme] = useState<ArtistContentStudioThemeMode>("dna");
  const [canvasAccent, setCanvasAccent] = useState<string>("");
  const [canvasFields, setCanvasFields] = useState<Record<string, string>>({});
  const [canvasTitle, setCanvasTitle] = useState<string>("");
  const [canvasCaption, setCanvasCaption] = useState<string>("");
  const [canvasPreviewUrl, setCanvasPreviewUrl] = useState<string | null>(null);
  const [canvasRendering, setCanvasRendering] = useState(false);
  const [canvasSaving, setCanvasSaving] = useState(false);
  const [canvasDownloading, setCanvasDownloading] = useState(false);
  const [exportedTemplateKeys, setExportedTemplateKeys] = useState<Record<string, boolean>>({});
  const [copiedCaption, setCopiedCaption] = useState(false);
  const canvasPreviewUrlRef = useRef<string | null>(null);
  const canvasRenderSeqRef = useRef(0);

  // Saved item deletion
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Phase 3 Content Intelligence & Evergreen Copy Adapter
  const [contentIntel, setContentIntel] = useState<any>(null);
  const [showCopyAdapter, setShowCopyAdapter] = useState(false);
  const [adaptTopic, setAdaptTopic] = useState("");
  const [adaptCaption, setAdaptCaption] = useState("");
  const [adaptBusy, setAdaptBusy] = useState(false);
  const [adaptedCopyList, setAdaptedCopyList] = useState<any[]>([]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(thumbUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      thumbUrlsRef.current = {};
      if (canvasPreviewUrlRef.current) {
        URL.revokeObjectURL(canvasPreviewUrlRef.current);
        canvasPreviewUrlRef.current = null;
      }
    };
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!workspaceId) return;
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const [studioRes, intelRes] = await Promise.all([
          api.contentStudio.getOverview(workspaceId),
          api.phase3Intelligence.getContentIntelligence(workspaceId).catch(() => null),
        ]);
        const sortedCols = [...(studioRes.collections || [])].sort(
          (a, b) => (a.order || 99) - (b.order || 99)
        );
        setEffectiveTier(studioRes.effectiveTier || "free");
        setIsDemoStudio(Boolean(studioRes.isDemo));
        if (typeof studioRes.monthlySavesLimit === "number") {
          setMonthlySaves({
            used: studioRes.monthlySavesUsed ?? 0,
            limit: studioRes.monthlySavesLimit,
          });
        } else {
          setMonthlySaves(null);
        }
        setStudioMeta(studioRes.studioAccess || null);
        setArtistPalette(studioRes.artistPalette || null);
        setCollections(sortedCols);
        setTemplates(studioRes.templates || []);
        setSavedItems(studioRes.savedItems || []);
        if (intelRes?.intelligence) setContentIntel(intelRes.intelligence);
        if (sortedCols.length > 0) {
          setCollectionFilter((prev) =>
            sortedCols.some((c) => c.id === prev) ? prev : sortedCols[0].id
          );
        }
      } catch (err: any) {
        onNotify(err?.message || "Failed to load Artist Content Studio.", "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [workspaceId, onNotify]
  );

  useEffect(() => {
    // Reset thumbnail cache when switching workspaces
    Object.values(thumbUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    thumbUrlsRef.current = {};
    thumbRequestedRef.current.clear();
    setThumbUrls({});
    setThumbErrors({});
    void loadData(false);
  }, [workspaceId, loadData]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => t.collectionId === collectionFilter);
  }, [templates, collectionFilter]);

  const activeCollectionMeta = useMemo(() => {
    return collections.find((c) => c.id === collectionFilter) || collections[0] || null;
  }, [collections, collectionFilter]);

  // Progressive thumbnail fetching (bounded concurrency = 3)
  useEffect(() => {
    if (!workspaceId || mode !== "collections" || filteredTemplates.length === 0) return;
    let cancelled = false;
    const queue = filteredTemplates.filter(
      (t) => !thumbRequestedRef.current.has(t.key) && !thumbUrlsRef.current[t.key]
    );
    if (queue.length === 0) return;

    queue.forEach((t) => thumbRequestedRef.current.add(t.key));
    let cursor = 0;

    const worker = async () => {
      while (!cancelled && cursor < queue.length) {
        const tpl = queue[cursor++];
        try {
          const blob = await api.contentStudio.renderTemplatePng(workspaceId, tpl.key, {
            aspectRatio: "1:1",
            themeMode: "dna",
            preview: true,
          });
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          thumbUrlsRef.current[tpl.key] = url;
          setThumbUrls((prev) => ({ ...prev, [tpl.key]: url }));
        } catch {
          if (!cancelled) {
            setThumbErrors((prev) => ({ ...prev, [tpl.key]: true }));
          }
        }
      }
    };

    const workers = Array.from({ length: Math.min(3, queue.length) }, () => worker());
    void Promise.all(workers);

    return () => {
      cancelled = true;
    };
  }, [workspaceId, mode, filteredTemplates]);

  const renderCanvasPreview = useCallback(
    async (
      tpl: StudioTemplateItem,
      ratio: ArtistContentStudioAspectRatio,
      theme: ArtistContentStudioThemeMode,
      accent: string,
      fields: Record<string, string>
    ) => {
      if (!workspaceId) return;
      const seq = ++canvasRenderSeqRef.current;
      setCanvasRendering(true);
      try {
        const blob = await api.contentStudio.renderTemplatePng(workspaceId, tpl.key, {
          aspectRatio: ratio,
          themeMode: theme,
          accentHex: /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : undefined,
          customFields: fields,
          preview: true,
        });
        if (seq !== canvasRenderSeqRef.current) return;
        const url = URL.createObjectURL(blob);
        if (canvasPreviewUrlRef.current) URL.revokeObjectURL(canvasPreviewUrlRef.current);
        canvasPreviewUrlRef.current = url;
        setCanvasPreviewUrl(url);
      } catch (err: any) {
        if (seq === canvasRenderSeqRef.current) {
          onNotify(err?.message || "Could not refresh preview.", "error");
        }
      } finally {
        if (seq === canvasRenderSeqRef.current) {
          setCanvasRendering(false);
        }
      }
    },
    [workspaceId, onNotify]
  );

  const openCanvas = useCallback(
    (tpl: StudioTemplateItem, preset?: ArtistContentStudioSavedItem) => {
      const nextRatio: ArtistContentStudioAspectRatio = "1:1";
      const nextTheme = preset?.themeMode || "dna";
      const nextAccent = preset?.accentHex || "";
      const nextFields = preset?.customFields ? { ...preset.customFields } : {};
      setActiveTemplate(tpl);
      setCanvasRatio(nextRatio);
      setCanvasTheme(nextTheme);
      setCanvasAccent(nextAccent);
      setCanvasFields(nextFields);
      setCanvasTitle(preset?.title || tpl.title);
      setCanvasCaption(preset?.caption || tpl.captionPrompt);
      setCopiedCaption(false);
      // Seed immediately with cached thumbnail while high-craft render loads
      if (!preset && thumbUrlsRef.current[tpl.key]) {
        setCanvasPreviewUrl(thumbUrlsRef.current[tpl.key]);
      } else {
        setCanvasPreviewUrl(null);
      }
      void renderCanvasPreview(tpl, nextRatio, nextTheme, nextAccent, nextFields);
    },
    [renderCanvasPreview]
  );

  const closeCanvas = () => {
    canvasRenderSeqRef.current += 1;
    setActiveTemplate(null);
    if (
      canvasPreviewUrlRef.current &&
      !Object.values(thumbUrlsRef.current).includes(canvasPreviewUrlRef.current)
    ) {
      URL.revokeObjectURL(canvasPreviewUrlRef.current);
    }
    canvasPreviewUrlRef.current = null;
    setCanvasPreviewUrl(null);
  };

  // Only 1:1 is unlocked currently; locked ratios cannot be selected
  const handleRatioChange = (next: ArtistContentStudioAspectRatio) => {
    const opt = RATIO_OPTIONS.find((r) => r.id === next);
    if (opt?.locked) return;
    setCanvasRatio(next);
    if (activeTemplate) {
      void renderCanvasPreview(activeTemplate, next, canvasTheme, canvasAccent, canvasFields);
    }
  };

  const handleThemeChange = (next: ArtistContentStudioThemeMode) => {
    setCanvasTheme(next);
    if (activeTemplate) {
      void renderCanvasPreview(activeTemplate, canvasRatio, next, canvasAccent, canvasFields);
    }
  };

  const handleAccentChange = (hex: string) => {
    setCanvasAccent(hex);
    if (activeTemplate) {
      void renderCanvasPreview(activeTemplate, canvasRatio, canvasTheme, hex, canvasFields);
    }
  };

  const handleSaveCreation = async () => {
    if (!workspaceId || !activeTemplate) return;
    if (!activeTemplate.unlocked) {
      if (activeTemplate.accessState === "upgrade_required") {
        onNotify("Upgrade to Pro to save and export this template.", "info");
        onNavigateSection?.("membership");
      } else {
        onNotify(activeTemplate.accessReason, "info");
      }
      return;
    }
    setCanvasSaving(true);
    try {
      const res = await api.contentStudio.saveItem(workspaceId, activeTemplate.key, {
        title: canvasTitle.trim() || activeTemplate.title,
        aspectRatio: canvasRatio,
        themeMode: canvasTheme,
        accentHex: /^#[0-9a-fA-F]{6}$/.test(canvasAccent) ? canvasAccent : undefined,
        customFields: canvasFields,
        caption: canvasCaption.trim() || undefined,
      });
      setSavedItems((prev) => [res.item, ...prev]);
      onNotify(`Saved "${res.item.title}" to Artist Content Studio.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not save creation.", "error");
    } finally {
      setCanvasSaving(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!workspaceId || !activeTemplate) return;
    if (!activeTemplate.unlocked) {
      if (activeTemplate.accessState === "upgrade_required") {
        onNotify("Upgrade to Pro to download this template.", "info");
        onNavigateSection?.("membership");
      } else {
        onNotify(activeTemplate.accessReason, "info");
      }
      return;
    }
    setCanvasDownloading(true);
    try {
      const blob = await api.contentStudio.renderTemplatePng(workspaceId, activeTemplate.key, {
        aspectRatio: canvasRatio,
        themeMode: canvasTheme,
        accentHex: /^#[0-9a-fA-F]{6}$/.test(canvasAccent) ? canvasAccent : undefined,
        customFields: canvasFields,
        preview: false,
        download: true,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeTemplate.key}_${canvasRatio.replace(":", "x")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportedTemplateKeys((prev) => ({ ...prev, [activeTemplate.key]: true }));
      onNotify(`Downloaded ${canvasRatio} PNG artwork.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Download failed.", "error");
    } finally {
      setCanvasDownloading(false);
    }
  };

  const handleDeleteSaved = async (item: ArtistContentStudioSavedItem) => {
    if (!workspaceId) return;
    setDeletingId(item.id);
    try {
      await api.contentStudio.deleteSavedItem(workspaceId, item.id);
      setSavedItems((prev) => prev.filter((s) => s.id !== item.id));
      onNotify(`Removed "${item.title}" from Saved Creations.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not remove saved item.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyCaption = async () => {
    if (!canvasCaption.trim()) return;
    try {
      await navigator.clipboard.writeText(canvasCaption.trim());
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      onNotify("Could not copy caption prompt.", "error");
    }
  };

  const handleCopyVaultText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedVaultKey(key);
      setTimeout(() => setCopiedVaultKey((cur) => (cur === key ? null : cur)), 1800);
      onNotify("Copied caption prompt.", "success");
    } catch {
      onNotify("Could not copy caption prompt.", "error");
    }
  };

  const captionVaultItems = useMemo(() => {
    const artistName =
      artistPalette?.artistName ||
      artistDNA?.stageName ||
      artistDNA?.artistName ||
      activeWorkspace?.name ||
      "Artist";
    const genre = artistPalette?.genre || artistDNA?.genre || "";
    const orderedTemplates = [...templates].sort((a, b) => {
      const orderA = collections.find((c) => c.id === a.collectionId)?.order ?? 99;
      const orderB = collections.find((c) => c.id === b.collectionId)?.order ?? 99;
      return orderA - orderB;
    });
    return orderedTemplates.map((tpl) => {
      const col = collections.find((c) => c.id === tpl.collectionId);
      const genreLine = genre ? ` · ${genre}` : "";
      const readyText = `${tpl.captionPrompt}\n\n— ${artistName}${genreLine}`;
      return {
        template: tpl,
        collectionLabel: col?.shortLabel || "Studio",
        hook: tpl.captionPrompt,
        readyText,
      };
    });
  }, [templates, collections, artistPalette, artistDNA, activeWorkspace?.name]);

  const templateByKey = useMemo(() => {
    const map = new Map<string, StudioTemplateItem>();
    for (const t of templates) map.set(t.key, t);
    return map;
  }, [templates]);

  if (loading && templates.length === 0) {
    return (
      <div className="bento-card p-10 flex items-center justify-center">
        <BrandLogoPreloader compact label="Loading Artist Content Studio" delayMs={60} />
      </div>
    );
  }

  const ratioMeta = RATIO_OPTIONS.find((r) => r.id === canvasRatio) || RATIO_OPTIONS[0];
  const paletteSwatches = [
    artistPalette?.primaryHex,
    artistPalette?.accentHex,
    artistPalette?.secondaryHex,
    artistPalette?.bgHex,
  ].filter((h): h is string => Boolean(h));

  return (
    <div className="space-y-5">
      {/* Studio Masthead — Obsidian + Signal Red Editorial Header */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Artist Content Studio</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Permanent artist content, ready between releases.
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Browse, customize, save, and export square 1:1 (1080×1080) visuals powered by your Artist DNA — completely separate from release-owned campaign kits.
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-400 tabular-nums pt-1">
              <span>{collections.length} Collections</span>
              <span className="text-zinc-600">·</span>
              <span>{templates.length} Templates</span>
              <span className="text-zinc-600">·</span>
              <span className="text-emerald-400 font-semibold">
                {studioMeta?.availableCount ?? 0} Unlocked
              </span>
              {savedItems.length > 0 && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span className="text-white font-semibold">{savedItems.length} Saved</span>
                </>
              )}
              <span className="text-zinc-600">·</span>
              <span>
                {effectiveTier === "premier"
                  ? "Premier Plan"
                  : effectiveTier === "pro"
                  ? "Pro Plan"
                  : "Legacy Plan"}
              </span>
              {monthlySaves && monthlySaves.limit > 0 && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span className="text-zinc-300 font-semibold">
                    {monthlySaves.used}/{monthlySaves.limit} Monthly Saves
                  </span>
                </>
              )}
              {isDemoStudio && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span className="text-amber-400 font-bold uppercase tracking-wider text-[10px]">
                    Demo Sandbox
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {paletteSwatches.length > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                <Palette className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <div className="flex items-center gap-1.5">
                  {paletteSwatches.slice(0, 4).map((hex, i) => (
                    <span
                      key={`${hex}-${i}`}
                      title={hex}
                      className="w-3.5 h-3.5 rounded-sm border border-white/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  DNA
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Simplified 4-Group Task Navigation */}
        <div className="mt-5 pt-4 border-t border-white/[0.07] space-y-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Content Studio views">
            {[
              {
                id: "plan" as const,
                targetMode: "planner" as const,
                label: "Plan",
                active: mode === "planner",
                count: plannerActiveSlots > 0 ? String(plannerActiveSlots) : "WEEKLY",
              },
              {
                id: "create" as const,
                targetMode: "producer" as const,
                label: "Create & Review",
                active: mode === "producer" || mode === "cover-brain" || mode === "motion-lyrics",
                count: producerPendingCount > 0 ? String(producerPendingCount) : "BRIEF",
              },
              {
                id: "library" as const,
                targetMode: "library" as const,
                label: "My Library",
                active: mode === "library",
                count: myContentCount > 0 ? String(myContentCount) : "DESK",
              },
              {
                id: "saved" as const,
                targetMode: "saved" as const,
                label: "Saved & Captions",
                active: mode === "saved" || mode === "captions" || mode === "collections",
                count: String(savedItems.length + captionVaultItems.length),
              },
            ].map((group) => (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={group.active}
                onClick={() => {
                  if (!group.active) setMode(group.targetMode);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  group.active
                    ? "bg-[#FF1E1E] text-white"
                    : "bg-white/[0.04] text-zinc-400 hover:text-white border border-white/[0.08]"
                }`}
              >
                <span>{group.label}</span>
                <span className={`tabular-nums text-[10px] ${group.active ? "text-white/85" : "text-zinc-500"}`}>
                  {group.count}
                </span>
              </button>
            ))}
          </div>

          {(mode === "producer" || mode === "cover-brain" || mode === "motion-lyrics") && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {[
                { id: "producer" as const, label: `Content Requests & Drafts (${producerPendingCount})` },
                { id: "motion-lyrics" as const, label: "Motion & Lyrics Brain" },
                { id: "cover-brain" as const, label: "Cover Art Brain" },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setMode(sub.id)}
                  className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                    mode === sub.id
                      ? "border-white/30 bg-white/[0.1] text-white"
                      : "border-white/[0.08] text-zinc-400 hover:text-white"
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          {(mode === "collections" || mode === "saved" || mode === "captions") && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {[
                { id: "saved" as const, label: `Saved Creations (${savedItems.length})` },
                { id: "captions" as const, label: `Caption Vault (${captionVaultItems.length})` },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setMode(sub.id)}
                  className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                    mode === sub.id
                      ? "border-white/30 bg-white/[0.1] text-white"
                      : "border-white/[0.08] text-zinc-400 hover:text-white"
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Phase 3 Content Intelligence & Evergreen Copy Adapter */}
      {contentIntel && (
        <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF1E1E]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Evergreen Content Intelligence</span>
                <span className="text-zinc-500">·</span>
                <span className="text-emerald-400">
                  Variety Score {contentIntel.consistencyDiagnostics?.varietyScore ?? 0}/100
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                {contentIntel.identityAlignment?.recommendedFamilyName
                  ? `Identity-aligned direction: ${contentIntel.identityAlignment.recommendedFamilyName}`
                  : "Tailored to your approved Artist DNA & identity"}{" "}
                · {contentIntel.consistencyDiagnostics?.itemsLast30Days ?? 0} evergreen item(s) in last 30d
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCopyAdapter((v) => !v)}
              className="rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/[0.1] cursor-pointer"
            >
              {showCopyAdapter ? "Hide Copy Adapter" : "Adapt Copy by Platform"}
            </button>
          </div>

          {Array.isArray(contentIntel.consistencyDiagnostics?.overusedAlerts) &&
            contentIntel.consistencyDiagnostics.overusedAlerts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {contentIntel.consistencyDiagnostics.overusedAlerts.slice(0, 2).map((al: any) => (
                  <div
                    key={al.id}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-2.5 py-1.5 text-[11px] text-amber-200"
                  >
                    <strong>{al.title}:</strong> {al.suggestion}
                  </div>
                ))}
              </div>
            )}

          {Array.isArray(contentIntel.calendarSuggestions) &&
            contentIntel.calendarSuggestions.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {contentIntel.calendarSuggestions.slice(0, 4).map((slot: any) => (
                  <div
                    key={slot.slotId}
                    className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
                      <span>{slot.dayWindow}</span>
                      <span className="text-[#FF1E1E]">{slot.platform.replace(/_/g, " ")}</span>
                    </div>
                    <div className="font-semibold text-white truncate">{slot.pillarLabel}</div>
                    <p className="text-[11px] text-zinc-400 line-clamp-2">{slot.angle}</p>
                  </div>
                ))}
              </div>
            )}

          {showCopyAdapter && workspaceId && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={adaptTopic}
                  onChange={(e) => setAdaptTopic(e.target.value)}
                  placeholder="Evergreen topic (e.g. Studio vocal warm-up ritual)"
                  className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={adaptCaption}
                  onChange={(e) => setAdaptCaption(e.target.value)}
                  placeholder="Base story or draft note (no release links)"
                  className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="button"
                disabled={adaptBusy}
                onClick={async () => {
                  setAdaptBusy(true);
                  try {
                    const res = await api.phase3Intelligence.adaptContentCopy(workspaceId, {
                      topic: adaptTopic.trim() || undefined,
                      baseCaption: adaptCaption.trim() || undefined,
                      useAi: true,
                    });
                    setAdaptedCopyList(res.adaptations || []);
                  } catch (err: any) {
                    onNotify(err?.message || "Could not adapt platform copy.", "error");
                  } finally {
                    setAdaptBusy(false);
                  }
                }}
                className="rounded-lg bg-[#FF1E1E] px-3.5 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {adaptBusy ? "Adapting..." : "Generate IG / TikTok / X Drafts"}
              </button>

              {adaptedCopyList.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {adaptedCopyList.map((a: any) => (
                    <div
                      key={a.platform}
                      className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 space-y-1"
                    >
                      <div className="font-mono text-[10px] uppercase font-bold text-emerald-400">
                        {a.platformLabel}
                      </div>
                      <div className="font-semibold text-white">{a.hook}</div>
                      <p className="text-[11px] text-zinc-300 leading-relaxed">{a.caption}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Admin Approval Notice Banner when workspace isn't approved yet */}
      {studioMeta && !studioMeta.studioApproved && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3.5 flex items-start gap-3">
          <Lock className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
          <div className="space-y-0.5 text-xs">
            <div className="flex items-center gap-2 font-bold text-amber-200">
              <span>Preview Mode — Exports Pending Admin Approval</span>
              <AttentionBeacon tone="amber" size="sm" />
            </div>
            <p className="text-amber-200/75 leading-relaxed">
              You can browse and preview every template right now. Direct 1:1 PNG downloads and saving unlock once KeedoHub Admin enables Artist Content Studio for your workspace.
            </p>
          </div>
        </div>
      )}

      {/* ==================== MODE 0: CONTENT PLANNER (PHASE 2) ==================== */}
      {mode === "planner" && (
        <ArtistContentPlannerPanel
          onNotify={onNotify}
          onNavigateSection={onNavigateSection}
          onActiveSlotCountChange={setPlannerActiveSlots}
        />
      )}

      {/* ==================== MODE 0B: REQUESTS & DRAFTS (PHASE 3) ==================== */}
      {mode === "producer" && (
        <ArtistContentProducerPanel
          onNotify={onNotify}
          onPendingCountChange={setProducerPendingCount}
        />
      )}

      {/* ==================== MODE 0C: MY CONTENT LIBRARY & SOCIAL DESK (PHASE 4) ==================== */}
      {mode === "library" && (
        <ArtistMyContentLibraryPanel
          onNotify={onNotify}
          onCountChange={setMyContentCount}
          onGoToProducer={() => setMode("producer")}
        />
      )}

      {/* ==================== MODE 1: COLLECTIONS LIBRARY ==================== */}
      {mode === "collections" && (
        <div className="space-y-4">
          {/* Prioritized Collection Filter Bar (starts with Identity, no All tab) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {collections.map((col) => {
              const count = templates.filter((t) => t.collectionId === col.id).length;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setCollectionFilter(col.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    collectionFilter === col.id
                      ? "bg-[#FF1E1E] text-white"
                      : "bg-[var(--bento-card-bg)] text-[var(--bento-muted)] border border-[var(--bento-border)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {col.shortLabel} ({count})
                </button>
              );
            })}
          </div>

          {activeCollectionMeta && (
            <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card-bg)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[var(--bento-text)]">
                  {activeCollectionMeta.label}
                </h2>
                <p className="text-xs text-[var(--bento-muted)] mt-0.5">
                  {activeCollectionMeta.description}
                </p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 shrink-0">
                {activeCollectionMeta.artDirectionNote}
              </span>
            </div>
          )}

          {/* 2-col Mobile / 4-col Desktop Gallery */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredTemplates.map((tpl) => {
              const url = thumbUrls[tpl.key];
              const failed = thumbErrors[tpl.key];
              const colMeta = collections.find((c) => c.id === tpl.collectionId);
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => openCanvas(tpl)}
                  className="group text-left rounded-xl border border-[var(--bento-border)] bg-[#0E0E12] overflow-hidden hover:border-[#FF1E1E]/60 transition-all cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-square w-full bg-[#14141A] overflow-hidden">
                    {url ? (
                      <img
                        src={url}
                        alt={tpl.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : failed ? (
                      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2 bg-[#14141A]">
                        <Layers className="w-6 h-6 text-zinc-600" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          {tpl.artDirectionLabel}
                        </span>
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#14141A] to-[#0B0B0E]">
                        <div className="w-5 h-5 rounded-full border-2 border-[#FF1E1E]/30 border-t-[#FF1E1E] animate-spin" />
                        <span className="text-[10px] font-semibold text-zinc-500">
                          Rendering preview
                        </span>
                      </div>
                    )}

                    {/* Top-right subtle lock/tier marker only when needed */}
                    {!tpl.unlocked && (
                      <div className="absolute top-2 right-2 rounded-md bg-black/75 border border-white/15 px-1.5 py-1 flex items-center gap-1 text-[10px] font-bold text-zinc-200 backdrop-blur-sm">
                        {tpl.accessState === "upgrade_required" ? (
                          <>
                            <Crown className="w-3 h-3 text-amber-400" />
                            <span>PRO</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 text-zinc-300" />
                            <span>LOCK</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-3 flex flex-col gap-1 flex-1">
                    <h3 className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-2">
                      {tpl.title}
                    </h3>
                    <div className="mt-auto pt-1 flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                      <span className="truncate">{colMeta?.shortLabel || "Studio"}</span>
                      <span className="shrink-0 tabular-nums font-semibold text-zinc-500">
                        1:1 · 1080×1080
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== MODE 2: SAVED CREATIONS ==================== */}
      {mode === "saved" && (
        <div className="space-y-4">
          {savedItems.length === 0 ? (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card-bg)] p-10 text-center space-y-3">
              <Bookmark className="w-8 h-8 text-zinc-500 mx-auto" />
              <h3 className="text-sm font-black text-[var(--bento-text)]">
                No saved creations yet
              </h3>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                Open any template inside Collections Library, customize the headline, palette, and aspect ratio, and save it here for instant re-export anytime.
              </p>
              <button
                type="button"
                onClick={() => setMode("collections")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#e01919] transition-colors cursor-pointer"
              >
                <span>Browse Collections</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {savedItems.map((item) => {
                const tpl = templateByKey.get(item.templateKey);
                const thumb = thumbUrls[item.templateKey];
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[#0E0E12] overflow-hidden flex flex-col min-w-0"
                  >
                    <div className="relative h-44 bg-[#14141A] overflow-hidden">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Layers className="w-6 h-6 text-zinc-600" />
                        </div>
                      )}
                      <div className="absolute bottom-2 left-2 rounded-md bg-black/80 px-2 py-0.5 text-[10px] font-bold text-zinc-200 tabular-nums border border-white/10">
                        {item.aspectRatio} · {item.themeMode.toUpperCase()}
                      </div>
                    </div>
                    <div className="p-4 flex flex-col gap-2 flex-1">
                      <div>
                        <h3 className="text-sm font-bold text-white line-clamp-2">
                          {item.title}
                        </h3>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {collections.find((c) => c.id === item.collectionId)?.label || "Artist Content Studio"}
                        </p>
                      </div>
                      <div className="mt-auto pt-2 flex items-center gap-2">
                        {tpl && (
                          <button
                            type="button"
                            onClick={() => openCanvas(tpl, item)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3 py-2 text-xs font-bold text-white hover:bg-[#e01919] transition-colors cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Open & Export</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteSaved(item)}
                          disabled={deletingId === item.id}
                          className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] p-2 text-zinc-400 hover:text-red-400 hover:border-red-500/40 transition-colors cursor-pointer"
                          title="Delete saved creation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== MODE 3: CAPTION VAULT ==================== */}
      {mode === "captions" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card-bg)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-[var(--bento-text)]">
                Caption Vault
              </h2>
              <p className="text-xs text-[var(--bento-muted)] mt-0.5">
                Ready-to-paste hooks paired with every studio poster and signed with your Artist DNA.
              </p>
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums shrink-0">
              {captionVaultItems.length} prompts
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {captionVaultItems.map(({ template: tpl, collectionLabel, hook, readyText }) => {
              const isCopied = copiedVaultKey === tpl.key;
              return (
                <div
                  key={tpl.key}
                  className="rounded-xl border border-[var(--bento-border)] bg-[#0E0E12] p-3 sm:p-4 flex flex-col gap-2.5 sm:gap-3 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#FF1E1E]">
                        {collectionLabel}
                      </span>
                      <h3 className="text-sm font-bold text-white leading-snug mt-0.5 truncate">
                        {tpl.title}
                      </h3>
                    </div>
                    <MessageSquareQuote className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed flex-1">
                    {hook}
                  </p>
                  <div className="pt-2 border-t border-white/[0.08] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyVaultText(tpl.key, readyText)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-[11px] font-bold text-zinc-200 hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{isCopied ? "Copied" : "Copy Caption"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCanvas(tpl)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FF1E1E] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#e01919] transition-colors cursor-pointer"
                    >
                      <span>Open 1:1</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== MODE 4: MUSIC COVER ART BRAIN ==================== */}
      {mode === "cover-brain" && workspaceId && (
        <CoverArtBrainPanel workspaceId={workspaceId} onNotify={onNotify} />
      )}

      {/* ==================== MODE 5: MOTION & LYRICS BRAIN ==================== */}
      {mode === "motion-lyrics" && workspaceId && (
        <MotionLyricsBrainPanel workspaceId={workspaceId} onNotify={onNotify} />
      )}

      {/* ==================== INTERACTIVE STUDIO CANVAS MODAL ==================== */}
      {activeTemplate && (
        <div
          className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Customize ${activeTemplate.title}`}
        >
          <div className="w-full max-w-5xl rounded-2xl border border-white/[0.12] bg-[#0B0B0E] shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
                  {collections.find((c) => c.id === activeTemplate.collectionId)?.label || "Artist Content Studio"}
                </div>
                <h2 className="text-sm sm:text-base font-black text-white truncate">
                  {activeTemplate.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeCanvas}
                className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-zinc-400 hover:text-white cursor-pointer shrink-0"
                aria-label="Close studio canvas"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
              {/* Left: Live Rendered Poster Canvas */}
              <div className="lg:col-span-7 bg-[#060608] p-4 sm:p-6 flex flex-col items-center justify-center gap-3 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
                <div
                  className={`relative w-full ${
                    canvasRatio === "9:16"
                      ? "max-w-[300px]"
                      : canvasRatio === "4:5"
                      ? "max-w-[380px]"
                      : "max-w-[440px]"
                  } ${ratioMeta.aspectClass} rounded-lg overflow-hidden border border-white/[0.1] bg-[#14141A]`}
                >
                  {canvasPreviewUrl ? (
                    <img
                      src={canvasPreviewUrl}
                      alt={activeTemplate.title}
                      className={`w-full h-full object-contain transition-opacity ${
                        canvasRendering ? "opacity-55" : "opacity-100"
                      }`}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <BrandLogoPreloader compact label="Rendering artwork" delayMs={40} />
                    </div>
                  )}
                  {canvasRendering && canvasPreviewUrl && (
                    <div className="absolute top-2.5 right-2.5 rounded-md bg-black/80 px-2 py-1 text-[10px] font-bold text-white flex items-center gap-1.5">
                      <RefreshCw className="w-3 h-3 animate-spin text-[#FF1E1E]" />
                      <span>Updating</span>
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-zinc-500 tabular-nums text-center">
                  {ratioMeta.label} · {ratioMeta.dims} · {activeTemplate.artDirectionLabel}
                </div>
              </div>

              {/* Right: Studio Controls */}
              <div className="lg:col-span-5 p-4 sm:p-6 space-y-5 overflow-y-auto">
                {/* Format Selector */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Export Ratio
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {RATIO_OPTIONS.map((opt) => {
                      const showFulfilledGlow =
                        opt.locked && Boolean(exportedTemplateKeys[activeTemplate.key]);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={opt.locked}
                          aria-disabled={opt.locked}
                          title={
                            showFulfilledGlow
                              ? `${opt.label} (${opt.dims}) locked — 1:1 export requirement fulfilled.`
                              : opt.locked
                              ? `${opt.label} (${opt.dims}) unlocks soon. Square 1:1 (1080×1080) is active now.`
                              : `Export ${opt.label} (${opt.dims})`
                          }
                          onClick={() => handleRatioChange(opt.id)}
                          className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                            showFulfilledGlow
                              ? "kh-locked-export-glow border-emerald-500/45 bg-emerald-500/[0.08] text-emerald-300/90 cursor-not-allowed opacity-90"
                              : opt.locked
                              ? "border-white/[0.06] bg-white/[0.02] text-zinc-600 cursor-not-allowed opacity-70"
                              : canvasRatio === opt.id
                              ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-white cursor-pointer"
                              : "border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:text-white cursor-pointer"
                          }`}
                        >
                          <div className="inline-flex items-center justify-center gap-1 text-xs font-black tabular-nums">
                            {opt.locked && (
                              <Lock
                                className={`w-3 h-3 shrink-0 ${
                                  showFulfilledGlow ? "text-emerald-400" : ""
                                }`}
                              />
                            )}
                            <span>{opt.label}</span>
                          </div>
                          <div className="text-[10px] opacity-75 tabular-nums">{opt.dims}</div>
                        </button>
                      );
                    })}
                  </div>
                  <p
                    className={`text-[10px] ${
                      exportedTemplateKeys[activeTemplate.key]
                        ? "text-emerald-400"
                        : "text-zinc-500"
                    }`}
                  >
                    {exportedTemplateKeys[activeTemplate.key]
                      ? "1:1 export fulfilled. 4:5 and 9:16 remain locked for now."
                      : "1:1 (1080×1080) is unlocked and default. 4:5 and 9:16 are locked for now."}
                  </p>
                </div>

                {/* Theme & Accent Controls */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Color Direction
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {THEME_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleThemeChange(t.id)}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors cursor-pointer ${
                          canvasTheme === t.id
                            ? "border-white bg-white text-[#0B0B0E]"
                            : "border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:text-white"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1.5">
                    {ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => handleAccentChange(hex)}
                        title={`Accent ${hex}`}
                        className={`w-6 h-6 rounded-md border transition-transform cursor-pointer ${
                          canvasAccent.toUpperCase() === hex
                            ? "border-white scale-110 ring-1 ring-white"
                            : "border-white/25 hover:scale-105"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <label className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-2 py-1 text-[10px] font-bold text-zinc-300 cursor-pointer">
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(canvasAccent) ? canvasAccent : (artistPalette?.primaryHex || "#FF1E1E")}
                        onChange={(e) => handleAccentChange(e.target.value.toUpperCase())}
                        className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <span>Custom</span>
                    </label>
                    {canvasAccent && (
                      <button
                        type="button"
                        onClick={() => handleAccentChange("")}
                        className="text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Editable Text Fields */}
                {activeTemplate.editableFields.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                        Poster Text
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          void renderCanvasPreview(
                            activeTemplate,
                            canvasRatio,
                            canvasTheme,
                            canvasAccent,
                            canvasFields
                          )
                        }
                        disabled={canvasRendering}
                        className="text-[10px] font-bold text-[#FF1E1E] hover:underline cursor-pointer"
                      >
                        Apply Preview
                      </button>
                    </div>
                    {activeTemplate.editableFields.map((field) => (
                      <div key={field.key} className="space-y-1">
                        <span className="text-[11px] font-semibold text-zinc-400">
                          {field.label}
                        </span>
                        <input
                          type="text"
                          value={canvasFields[field.key] || ""}
                          onChange={(e) =>
                            setCanvasFields((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          placeholder={field.placeholder}
                          className="w-full rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FF1E1E]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Title & Caption Prompt */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                      Caption Prompt
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleCopyCaption()}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      {copiedCaption ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCaption ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={canvasCaption}
                    onChange={(e) => setCanvasCaption(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-[#FF1E1E]"
                  />
                </div>

                {/* Direct Actions — Zero Studio Request Required */}
                <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                  {!activeTemplate.unlocked && (
                    <p className="text-[11px] text-amber-300 leading-relaxed">
                      {activeTemplate.accessReason}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveCreation()}
                      disabled={canvasSaving}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.15] bg-white/[0.06] px-4 py-2.5 text-xs font-bold text-white hover:bg-white/[0.1] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>{canvasSaving ? "Saving…" : "Save to Studio"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadPng()}
                      disabled={canvasDownloading}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#e01919] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {canvasDownloading
                          ? "Exporting…"
                          : !activeTemplate.unlocked
                          ? activeTemplate.accessState === "upgrade_required"
                            ? "Upgrade to Pro"
                            : "Locked"
                          : `Download ${canvasRatio}`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default ArtistContentStudioView;
