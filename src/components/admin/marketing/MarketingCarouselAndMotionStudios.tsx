import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { api } from "../../../services/api";
import type {
  MarketingCarouselRecord,
  MarketingCarouselSlide,
  MarketingContentItemRecord,
  MarketingMotionAssetRecord,
  MarketingMotionConceptId,
  MarketingPlatformFormat,
} from "../../../types";
import { ALL_FORMAT_ORDER, FORMAT_SHORT, triggerBlobDownload } from "./marketingHelpers";

// =========================================================================
// MULTI-SLIDE CAROUSEL STUDIO (TRUE SLIDES + REAL ZIP EXPORT)
// =========================================================================

export const MarketingCarouselStudio: React.FC<{
  canMutate: boolean;
  onFlash: (msg: string) => void;
}> = ({ canMutate, onFlash }) => {
  const [carousels, setCarousels] = useState<MarketingCarouselRecord[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [selectedSlideIdx, setSelectedSlideIdx] = useState(0);
  const [slidePreviewUrl, setSlidePreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [previewBump, setPreviewBump] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.khMarketing.listCarousels();
      const list = res.carousels || [];
      setCarousels(list);
      setActiveId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0]?.id || ""));
    } catch (err: any) {
      onFlash(err?.message || "Failed to load carousels.");
    } finally {
      setLoading(false);
    }
  }, [onFlash]);

  useEffect(() => {
    load();
  }, [load]);

  const active = carousels.find((c) => c.id === activeId) || null;
  const safeSlideIdx = active ? Math.min(selectedSlideIdx, Math.max(0, active.slides.length - 1)) : 0;

  useEffect(() => {
    if (!active || !active.slides.length) {
      if (slidePreviewUrl) {
        URL.revokeObjectURL(slidePreviewUrl);
        setSlidePreviewUrl(null);
      }
      return;
    }
    let cancelled = false;
    api.khMarketing
      .fetchCarouselSlideBlob(active.id, safeSlideIdx)
      .then((blob) => {
        if (cancelled) return;
        const nextUrl = URL.createObjectURL(blob);
        setSlidePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active?.id, safeSlideIdx, previewBump]);

  const handleCreate = async () => {
    if (!canMutate) return;
    try {
      const res = await api.khMarketing.createCarousel({
        title: "New KeedoHub Carousel",
        format: "ig_carousel_4x5",
        slides: [
          {
            id: `sl_${Date.now()}_1`,
            order: 0,
            role: "cover",
            hook: "SWIPE GUIDE",
            headline: "5 Things Every Release Needs",
            bodyCopy: "Before Friday arrives, make sure these essentials are locked.",
            cta: "Swipe Next",
            themeOverride: "default",
          },
          {
            id: `sl_${Date.now()}_2`,
            order: 1,
            role: "point",
            hook: "STEP 01",
            headline: "01. Master Audio & Splits",
            bodyCopy: "Archive your lossless master and confirm contributor percentages early.",
            cta: "Next",
            themeOverride: "default",
          },
          {
            id: `sl_${Date.now()}_3`,
            order: 2,
            role: "cta",
            hook: "KEEDOHUB",
            headline: "Run Your Next Era With Structure",
            bodyCopy: "KeedoHub keeps releases, visual assets, and press kits in one place.",
            cta: "Explore KeedoHub",
            themeOverride: "default",
          },
        ],
      });
      await load();
      setActiveId(res.carousel.id);
      setSelectedSlideIdx(0);
      onFlash("Created multi-slide carousel.");
    } catch (err: any) {
      onFlash(err?.message || "Could not create carousel.");
    }
  };

  const updateSlideLocal = (idx: number, patch: Partial<MarketingCarouselSlide>) => {
    if (!active) return;
    const nextSlides = active.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    setCarousels((prev) => prev.map((c) => (c.id === active.id ? { ...c, slides: nextSlides } : c)));
  };

  const handleAddSlide = () => {
    if (!active) return;
    const next: MarketingCarouselSlide = {
      id: `sl_${Date.now()}`,
      order: active.slides.length,
      role: "point",
      hook: `SLIDE ${String(active.slides.length + 1).padStart(2, "0")}`,
      headline: `Slide ${active.slides.length + 1}`,
      bodyCopy: "Key takeaway for independent music artists.",
      cta: "Next",
      themeOverride: "default",
    };
    setCarousels((prev) =>
      prev.map((c) => (c.id === active.id ? { ...c, slides: [...c.slides, next] } : c))
    );
    setSelectedSlideIdx(active.slides.length);
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    if (!active) return;
    const target = idx + dir;
    if (target < 0 || target >= active.slides.length) return;
    const copy = [...active.slides];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    const reordered = copy.map((s, i) => ({ ...s, order: i }));
    setCarousels((prev) => prev.map((c) => (c.id === active.id ? { ...c, slides: reordered } : c)));
    setSelectedSlideIdx(target);
  };

  const handleRemoveSlide = (idx: number) => {
    if (!active || active.slides.length <= 1) return;
    const next = active.slides.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i }));
    setCarousels((prev) => prev.map((c) => (c.id === active.id ? { ...c, slides: next } : c)));
    setSelectedSlideIdx(Math.max(0, idx - 1));
  };

  const handleSave = async () => {
    if (!active || !canMutate) return;
    setSaving(true);
    try {
      await api.khMarketing.updateCarousel(active.id, {
        title: active.title,
        format: active.format,
        slides: active.slides,
      });
      setPreviewBump((n) => n + 1);
      onFlash("Saved carousel slides and re-rendered preview.");
    } catch (err: any) {
      onFlash(err?.message || "Failed to save carousel.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportZip = async () => {
    if (!active) return;
    setExporting(true);
    try {
      const blob = await api.khMarketing.fetchCarouselZipBlob(active.id);
      const name = active.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "carousel";
      triggerBlobDownload(blob, `${name}_slides.zip`);
      await load();
      onFlash(`Exported ${active.slides.length}-slide ZIP package.`);
    } catch (err: any) {
      onFlash(err?.message || "ZIP export failed.");
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!active || !canMutate) return;
    try {
      await api.khMarketing.deleteCarousel(active.id);
      await load();
      onFlash("Deleted carousel.");
    } catch (err: any) {
      onFlash(err?.message || "Could not delete carousel.");
    }
  };

  const slide = active?.slides[safeSlideIdx] || null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-theme-card border border-theme-main rounded-xl px-4 py-3">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Layers className="w-4 h-4 text-[#FF1E1E] shrink-0" />
          <select
            value={activeId}
            onChange={(e) => {
              setActiveId(e.target.value);
              setSelectedSlideIdx(0);
            }}
            className="text-xs font-semibold bg-theme-elevated border border-theme-main rounded-lg px-3 py-2 text-theme-main min-w-[200px] max-w-md"
          >
            {carousels.length === 0 && <option value="">No carousels yet</option>}
            {carousels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.slides.length} slides · {c.status})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canMutate && (
            <button
              type="button"
              onClick={handleCreate}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Carousel</span>
            </button>
          )}
          {active && canMutate && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving…" : "Save Slides"}</span>
            </button>
          )}
          {active && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportZip}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? "Zipping…" : "Export ZIP"}</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-theme-muted">Loading Carousel Studio…</div>
      ) : !active ? (
        <div className="border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted space-y-2">
          <p className="font-bold text-theme-main">No carousels created yet</p>
          <p>Create a multi-slide carousel to edit individual slides and export a real ZIP of PNGs.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Slide Preview */}
          <div className="xl:col-span-5 bg-theme-card border border-theme-main rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-theme-muted">
              <span>Slide {safeSlideIdx + 1} of {active.slides.length}</span>
              <span>{FORMAT_SHORT[active.format] || active.format}</span>
            </div>
            <div className="bg-[#080808] rounded-lg p-2 flex items-center justify-center min-h-[320px]">
              {slidePreviewUrl ? (
                <img
                  src={slidePreviewUrl}
                  alt={`Slide ${safeSlideIdx + 1}`}
                  className="max-h-[420px] w-auto rounded object-contain"
                />
              ) : (
                <span className="text-xs text-neutral-400">Rendering slide preview…</span>
              )}
            </div>
            {canMutate && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="text-[11px] text-theme-muted hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Carousel
                </button>
              </div>
            )}
          </div>

          {/* Slide List + Active Slide Editor */}
          <div className="xl:col-span-7 space-y-4">
            <div className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-theme-main">Carousel Title</span>
                  <input
                    value={active.title}
                    onChange={(e) =>
                      setCarousels((prev) =>
                        prev.map((c) => (c.id === active.id ? { ...c, title: e.target.value } : c))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-theme-main">Output Format</span>
                  <select
                    value={active.format}
                    onChange={(e) =>
                      setCarousels((prev) =>
                        prev.map((c) =>
                          c.id === active.id
                            ? { ...c, format: e.target.value as MarketingPlatformFormat }
                            : c
                        )
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  >
                    {ALL_FORMAT_ORDER.map((f) => (
                      <option key={f} value={f}>{FORMAT_SHORT[f]}</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Slide strip */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-theme-main/60">
                {active.slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSlideIdx(idx)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono cursor-pointer ${
                      idx === safeSlideIdx
                        ? "bg-[#FF1E1E] text-white font-bold"
                        : "bg-theme-elevated border border-theme-main text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    {String(idx + 1).padStart(2, "0")} · {s.role}
                  </button>
                ))}
                {canMutate && (
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    className="px-2.5 py-1.5 rounded-lg border border-dashed border-theme-main text-[11px] text-theme-muted hover:text-theme-main inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Slide
                  </button>
                )}
              </div>
            </div>

            {slide && (
              <div className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-theme-main/60 pb-2">
                  <span className="font-bold text-theme-main">Editing Slide {safeSlideIdx + 1}</span>
                  {canMutate && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safeSlideIdx === 0}
                        onClick={() => handleMoveSlide(safeSlideIdx, -1)}
                        className="p-1.5 rounded border border-theme-main disabled:opacity-40 cursor-pointer"
                        title="Move slide up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={safeSlideIdx >= active.slides.length - 1}
                        onClick={() => handleMoveSlide(safeSlideIdx, 1)}
                        className="p-1.5 rounded border border-theme-main disabled:opacity-40 cursor-pointer"
                        title="Move slide down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={active.slides.length <= 1}
                        onClick={() => handleRemoveSlide(safeSlideIdx)}
                        className="p-1.5 rounded border border-theme-main text-theme-muted hover:text-[#FF1E1E] disabled:opacity-40 cursor-pointer"
                        title="Remove slide"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold text-theme-main">Hook / Kicker</span>
                    <input
                      value={slide.hook || ""}
                      onChange={(e) => updateSlideLocal(safeSlideIdx, { hook: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-theme-main">CTA</span>
                    <input
                      value={slide.cta || ""}
                      onChange={(e) => updateSlideLocal(safeSlideIdx, { cta: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Headline</span>
                  <input
                    value={slide.headline}
                    onChange={(e) => updateSlideLocal(safeSlideIdx, { headline: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main font-semibold"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Supporting Text</span>
                  <textarea
                    rows={3}
                    value={slide.bodyCopy || ""}
                    onChange={(e) => updateSlideLocal(safeSlideIdx, { bodyCopy: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// MOTION & VIDEO STUDIO (10 CONCEPTS + REAL FFMPEG H.264 MP4 RENDERING)
// =========================================================================

export const MarketingMotionStudio: React.FC<{
  items: MarketingContentItemRecord[];
  canMutate: boolean;
  onFlash: (msg: string) => void;
}> = ({ items, canMutate, onFlash }) => {
  const [ffmpegAvailable, setFfmpegAvailable] = useState(false);
  const [concepts, setConcepts] = useState<
    Array<{
      id: MarketingMotionConceptId;
      label: string;
      defaultDurationSec: number;
      recommendedFormat: MarketingPlatformFormat;
      description: string;
    }>
  >([]);
  const [assets, setAssets] = useState<Array<MarketingMotionAssetRecord & { fileUrl?: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [renderingId, setRenderingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [concept, setConcept] = useState<MarketingMotionConceptId>("kinetic_typography");
  const [format, setFormat] = useState<MarketingPlatformFormat>("ig_story_9x16");
  const [sourceItemId, setSourceItemId] = useState<string>(items[0]?.id || "");
  const [durationSec, setDurationSec] = useState(6);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.khMarketing.listMotionAssets();
      setFfmpegAvailable(Boolean(res.ffmpegAvailable));
      setConcepts(res.concepts || []);
      setAssets(res.assets || []);
    } catch (err: any) {
      onFlash(err?.message || "Failed to load Motion Studio.");
    } finally {
      setLoading(false);
    }
  }, [onFlash]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!playingId) {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
        setVideoUrl(null);
      }
      return;
    }
    let cancelled = false;
    api.khMarketing
      .fetchMotionVideoBlob(playingId, false)
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setVideoUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch((err) => onFlash(err?.message || "Could not load video preview."));
    return () => {
      cancelled = true;
    };
  }, [playingId, onFlash]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setCreating(true);
    try {
      const linked = items.find((i) => i.id === sourceItemId);
      await api.khMarketing.createMotionAsset({
        title: title.trim() || `${linked?.title || "KeedoHub"} Motion`,
        concept,
        format,
        durationSec,
        linkedItemId: sourceItemId || undefined,
      });
      setTitle("");
      await load();
      onFlash("Created motion concept (status: planned).");
    } catch (err: any) {
      onFlash(err?.message || "Could not create motion asset.");
    } finally {
      setCreating(false);
    }
  };

  const handleRender = async (id: string) => {
    if (!canMutate) return;
    setRenderingId(id);
    try {
      await api.khMarketing.renderMotionAsset(id);
      await load();
      setPlayingId(id);
      onFlash("Rendered real H.264 MP4 video.");
    } catch (err: any) {
      onFlash(err?.message || "MP4 render failed.");
    } finally {
      setRenderingId(null);
    }
  };

  const handleDownload = async (asset: MarketingMotionAssetRecord) => {
    try {
      const blob = await api.khMarketing.fetchMotionVideoBlob(asset.id, true);
      const name = asset.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "motion";
      triggerBlobDownload(blob, `${name}.mp4`);
      await load();
    } catch (err: any) {
      onFlash(err?.message || "Video download failed.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.khMarketing.deleteMotionAsset(id);
      if (playingId === id) setPlayingId(null);
      await load();
      onFlash("Deleted motion asset.");
    } catch (err: any) {
      onFlash(err?.message || "Delete failed.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-theme-card border border-theme-main rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Film className="w-4 h-4 text-[#FF1E1E]" />
          <span className="font-bold text-theme-main">Motion &amp; Video Studio</span>
          <span className="text-theme-muted">· {concepts.length} reusable concepts</span>
        </div>
        <span className={`font-mono text-[11px] ${ffmpegAvailable ? "text-emerald-500" : "text-amber-500"}`}>
          {ffmpegAvailable ? "FFmpeg MP4 Renderer Ready" : "FFmpeg unavailable (planning mode)"}
        </span>
      </div>

      {canMutate && (
        <form
          onSubmit={handleCreate}
          className="bg-theme-card border border-theme-main rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs"
        >
          <label className="md:col-span-3 space-y-1">
            <span className="font-semibold text-theme-main">Title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Friday Spotlight Reel"
              className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            />
          </label>
          <label className="md:col-span-3 space-y-1">
            <span className="font-semibold text-theme-main">Concept</span>
            <select
              value={concept}
              onChange={(e) => setConcept(e.target.value as MarketingMotionConceptId)}
              className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            >
              {concepts.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-semibold text-theme-main">Source Post</span>
            <select
              value={sourceItemId}
              onChange={(e) => setSourceItemId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>{it.title}</option>
              ))}
            </select>
          </label>
          <label className="md:col-span-1 space-y-1">
            <span className="font-semibold text-theme-main">Sec</span>
            <input
              type="number"
              min={3}
              max={15}
              value={durationSec}
              onChange={(e) => setDurationSec(Math.min(15, Math.max(3, Number(e.target.value))))}
              className="w-full px-2 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main font-mono"
            />
          </label>
          <label className="md:col-span-1 space-y-1">
            <span className="font-semibold text-theme-main">Size</span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as MarketingPlatformFormat)}
              className="w-full px-2 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            >
              {ALL_FORMAT_ORDER.map((f) => (
                <option key={f} value={f}>{FORMAT_SHORT[f]}</option>
              ))}
            </select>
          </label>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="w-full px-3 py-2 rounded-lg bg-[#FF1E1E] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Plan</span>
            </button>
          </div>
        </form>
      )}

      {videoUrl && playingId && (
        <div className="bg-[#080808] border border-theme-main rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-neutral-300">
            <span className="font-mono">MP4 Preview</span>
            <button type="button" onClick={() => setPlayingId(null)} className="hover:text-white cursor-pointer">
              Close
            </button>
          </div>
          <video src={videoUrl} controls className="max-h-[420px] mx-auto rounded" />
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-xs text-theme-muted">Loading motion assets…</div>
      ) : assets.length === 0 ? (
        <div className="border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
          No motion assets yet. Create a concept above and render an H.264 MP4 when ready.
        </div>
      ) : (
        <div className="divide-y divide-theme-main border border-theme-main rounded-xl bg-theme-card overflow-hidden">
          {assets.map((asset) => (
            <div key={asset.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase">
                  <span className={`px-1.5 py-0.5 rounded border ${
                    asset.status === "rendered" || asset.status === "exported"
                      ? "border-emerald-500/40 text-emerald-500"
                      : "border-theme-main text-theme-muted"
                  }`}>
                    {asset.status}
                  </span>
                  <span className="text-theme-muted">{asset.concept.replace(/_/g, " ")}</span>
                  <span className="text-theme-muted">· {asset.durationSec}s · {FORMAT_SHORT[asset.format] || asset.format}</span>
                </div>
                <p className="text-sm font-bold text-theme-main truncate">{asset.title}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canMutate && ffmpegAvailable && (
                  <button
                    type="button"
                    disabled={renderingId === asset.id}
                    onClick={() => handleRender(asset.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#FF1E1E] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {renderingId === asset.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                    <span>{asset.hasRenderedVideo ? "Re-render MP4" : "Render MP4"}</span>
                  </button>
                )}
                {asset.hasRenderedVideo && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPlayingId(asset.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-theme-main text-theme-main hover:bg-theme-elevated cursor-pointer"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(asset)}
                      className="px-2.5 py-1.5 rounded-lg border border-theme-main text-theme-main hover:bg-theme-elevated inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> MP4
                    </button>
                  </>
                )}
                {canMutate && (
                  <button
                    type="button"
                    onClick={() => handleDelete(asset.id)}
                    className="p-1.5 text-theme-muted hover:text-[#FF1E1E] cursor-pointer"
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
  );
};
