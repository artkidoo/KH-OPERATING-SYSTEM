import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Film,
  ImagePlus,
  Layers,
  Pencil,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  Trash2,
  Wand2,
} from "lucide-react";
import { api } from "../../../services/api";
import type {
  MarketingCampaignRecord,
  MarketingCompositionArchetype,
  MarketingCompositionSignature,
  MarketingContentItemRecord,
  MarketingContentStatus,
  MarketingDesignFamilyId,
  MarketingKitRecord,
  MarketingPlatformFormat,
  MarketingQcReport,
  MarketingSimilarityWarning,
} from "../../../types";
import { AuthMarketingImg } from "./AuthMarketingImg";
import {
  ALL_FORMAT_ORDER,
  FORMAT_SHORT,
  FRANCHISE_SHORT,
  STATUS_LABEL,
  formatShortDate,
  triggerBlobDownload,
} from "./marketingHelpers";
import {
  MarketingCarouselStudio,
  MarketingMotionStudio,
} from "./MarketingCarouselAndMotionStudios";

interface MarketingWorkshopViewProps {
  items: MarketingContentItemRecord[];
  activeItemId: string;
  onSelectItem: (id: string) => void;
  campaigns: MarketingCampaignRecord[];
  kits: MarketingKitRecord[];
  archetypes: Array<{
    id: MarketingCompositionArchetype;
    label: string;
    family: MarketingDesignFamilyId;
    summary: string;
    defaultSignature: MarketingCompositionSignature;
  }>;
  designFamilies: Array<{
    id: MarketingDesignFamilyId;
    code: string;
    label: string;
  }>;
  formats: Record<
    MarketingPlatformFormat,
    {
      format: MarketingPlatformFormat;
      platformLabel: string;
      ratio: string;
      width: number;
      height: number;
      notes: string;
      locked?: boolean;
    }
  >;
  canMutate: boolean;
  onSaveItem: (id: string, patch: Partial<MarketingContentItemRecord>) => Promise<MarketingSimilarityWarning[]>;
  onTransitionStatus: (
    id: string,
    status: MarketingContentStatus,
    options?: { note?: string; plannedDate?: string }
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onItemReplaced?: (item: MarketingContentItemRecord) => void;
}

function buildPublicUrl(dest?: string): string {
  const path = (dest || "/").trim();
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `https://keedohub.com.ng${normalized === "/" ? "" : normalized}`;
}

export const MarketingWorkshopView: React.FC<MarketingWorkshopViewProps> = ({
  items,
  activeItemId,
  onSelectItem,
  designFamilies,
  formats,
  canMutate,
  onSaveItem,
  onTransitionStatus,
  onDeleteItem,
  onItemReplaced,
}) => {
  const [studioMode, setStudioMode] = useState<"poster" | "carousel" | "motion">("poster");
  const [selectedFormat, setSelectedFormat] = useState<MarketingPlatformFormat>("fb_feed_1x1");
  const [showSafeZones, setShowSafeZones] = useState(false);

  const activeItem = items.find((i) => i.id === activeItemId) || items[0] || null;

  const [form, setForm] = useState<Partial<MarketingContentItemRecord>>({});
  const [hashtagsText, setHashtagsText] = useState("");
  const [editingCopy, setEditingCopy] = useState(false);
  const [previewBump, setPreviewBump] = useState(0);
  const [saving, setSaving] = useState(false);
  const [autoPreparing, setAutoPreparing] = useState(false);
  const [generatingVisual, setGeneratingVisual] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [runningQc, setRunningQc] = useState(false);
  const [qcReport, setQcReport] = useState<MarketingQcReport | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; tone: "ok" | "info" } | null>(null);

  useEffect(() => {
    if (!activeItem) return;
    setForm({
      title: activeItem.title,
      headline: activeItem.headline,
      hook: activeItem.hook,
      supportingCopy: activeItem.supportingCopy,
      caption: activeItem.caption,
      cta: activeItem.cta,
      suggestedDestination: activeItem.suggestedDestination,
      themeOverride: activeItem.themeOverride || "default",
      accentOverride: activeItem.accentOverride || "",
      compositionSignature: activeItem.compositionSignature,
    });
    setHashtagsText((activeItem.hashtags || []).join(" "));
    setEditingCopy(false);
    setQcReport(null);
    setFeedback(null);
  }, [activeItem?.id, activeItem?.updatedAt]);

  const flashMsg = (text: string) => setFeedback({ text, tone: "info" });

  if (studioMode !== "poster") {
    return (
      <div className="space-y-4">
        <div className="inline-flex rounded-lg border border-theme-main overflow-hidden">
          {[
            { id: "poster" as const, label: "Poster Studio", icon: Wand2 },
            { id: "carousel" as const, label: "Carousel Studio", icon: Layers },
            { id: "motion" as const, label: "Motion MP4 Studio", icon: Film },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setStudioMode(m.id)}
                className={`px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  studioMode === m.id
                    ? "bg-[#FF1E1E] text-white"
                    : "bg-theme-card text-theme-muted hover:text-theme-main"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && <p className="text-xs text-emerald-500 px-1">{feedback.text}</p>}

        {studioMode === "carousel" ? (
          <MarketingCarouselStudio canMutate={canMutate} onFlash={flashMsg} />
        ) : (
          <MarketingMotionStudio items={items} canMutate={canMutate} onFlash={flashMsg} />
        )}
      </div>
    );
  }

  if (!activeItem) {
    return (
      <div className="border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
        Select or create a marketing post to open the studio.
      </div>
    );
  }

  const fmtMeta = formats[selectedFormat] || {
    format: selectedFormat,
    platformLabel: FORMAT_SHORT[selectedFormat],
    ratio: "1:1",
    width: 1080,
    height: 1080,
    notes: "",
  };

  const shareUrl = buildPublicUrl(activeItem.suggestedDestination);
  const hashtagsLine = (activeItem.hashtags || []).join(" ");
  const fullShareText = [
    activeItem.caption || activeItem.mainMessage || activeItem.headline,
    hashtagsLine,
    shareUrl,
  ]
    .filter(Boolean)
    .join("\n\n");

  const shortXText = `${(activeItem.headline || activeItem.title).slice(0, 120)}\n\n${(activeItem.hook || "").slice(0, 90)}`.trim();

  const flashCopied = (key: string, note: string) => {
    setCopiedKey(key);
    setFeedback({ text: note, tone: "ok" });
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2400);
  };

  const copyToClipboard = async (text: string, key: string, note: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flashCopied(key, note);
    } catch {
      setFeedback({ text: "Copy blocked by browser — select text manually.", tone: "info" });
    }
  };

  const handleDownloadPng = async (silent = false) => {
    setDownloading(true);
    try {
      const blob = await api.khMarketing.fetchRenderBlob(activeItem.id, {
        format: selectedFormat,
        safeZones: false,
        download: true,
      });
      const safeName = activeItem.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48);
      triggerBlobDownload(blob, `${safeName}_${selectedFormat}.png`);
      if (!silent) {
        setFeedback({
          text: `Downloaded ${FORMAT_SHORT[selectedFormat]} (${fmtMeta.width}×${fmtMeta.height}) PNG.`,
          tone: "ok",
        });
      }
    } catch (err: any) {
      setFeedback({ text: err?.message || "PNG export failed", tone: "info" });
    } finally {
      setDownloading(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      await copyToClipboard(fullShareText, "native", "Caption, hashtags & link copied.");
      return;
    }
    try {
      const blob = await api.khMarketing.fetchRenderBlob(activeItem.id, {
        format: selectedFormat,
        safeZones: false,
      });
      const file = new File(
        [blob],
        `${activeItem.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}_${selectedFormat}.png`,
        { type: "image/png" }
      );
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: activeItem.headline || activeItem.title, text: fullShareText, files: [file] });
        setFeedback({ text: "Shared via device share sheet.", tone: "ok" });
        return;
      }
      await navigator.share({ title: activeItem.headline || activeItem.title, text: fullShareText, url: shareUrl });
    } catch {
      await copyToClipboard(fullShareText, "native", "Caption & hashtags copied.");
    }
  };

  const handleAutoPrepare = async () => {
    if (!canMutate) return;
    setAutoPreparing(true);
    setFeedback(null);
    try {
      const res = await api.khMarketing.autoPrepareItem(activeItem.id);
      if (onItemReplaced && res.item) onItemReplaced(res.item);
      setPreviewBump((n) => n + 1);
      setEditingCopy(false);
      setFeedback({
        text:
          res.source === "ai"
            ? "Auto-prepared copy with Gemini AI and refreshed preview."
            : "Auto-prepared copy (deterministic preset) and refreshed preview.",
        tone: "ok",
      });
    } catch (err: any) {
      setFeedback({ text: err?.message || "Auto-prepare failed.", tone: "info" });
    } finally {
      setAutoPreparing(false);
    }
  };

  const handleGenerateVisual = async () => {
    if (!canMutate) return;
    setGeneratingVisual(true);
    try {
      const ratio = fmtMeta.ratio === "9:16" ? "9:16" : fmtMeta.ratio === "16:9" ? "16:9" : "1:1";
      const res = await api.khMarketing.generateVisual(activeItem.id, activeItem.imageDirection || activeItem.headline, ratio);
      if (res.item && onItemReplaced) onItemReplaced(res.item);
      setPreviewBump((n) => n + 1);
      setFeedback({ text: res.note || "Generated AI background visual and stored in Marketing Library.", tone: "ok" });
    } catch (err: any) {
      setFeedback({ text: err?.message || "AI image generation unavailable without GEMINI_API_KEY.", tone: "info" });
    } finally {
      setGeneratingVisual(false);
    }
  };

  const handleRunQc = async () => {
    setRunningQc(true);
    try {
      const res = await api.khMarketing.runQc(activeItem.id);
      setQcReport(res.report);
      setFeedback({
        text: `Quality Control: ${res.report.passedCount}/${res.report.totalCount} checks passed.`,
        tone: res.report.overallStatus === "pass" ? "ok" : "info",
      });
    } catch (err: any) {
      setFeedback({ text: err?.message || "QC check failed.", tone: "info" });
    } finally {
      setRunningQc(false);
    }
  };

  const handleSave = async () => {
    if (!canMutate) return;
    setSaving(true);
    setFeedback(null);
    try {
      const parsedHashtags = hashtagsText
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onSaveItem(activeItem.id, {
        ...form,
        preferredFormat: selectedFormat,
        hashtags: parsedHashtags,
        accentOverride: form.accentOverride || undefined,
      });
      setPreviewBump((n) => n + 1);
      setEditingCopy(false);
      setFeedback({ text: `Saved changes and re-rendered ${FORMAT_SHORT[selectedFormat]} poster.`, tone: "ok" });
    } catch (err: any) {
      setFeedback({ text: err?.message || "Save failed", tone: "info" });
    } finally {
      setSaving(false);
    }
  };

  const isPosted = activeItem.status === "published";
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(fullShareText)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shortXText)}&url=${encodeURIComponent(shareUrl)}`;
  const waHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(fullShareText)}`;

  return (
    <div className="space-y-4">
      {/* Studio Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-theme-main overflow-hidden">
          {[
            { id: "poster" as const, label: "Poster Studio", icon: Wand2 },
            { id: "carousel" as const, label: "Carousel Studio", icon: Layers },
            { id: "motion" as const, label: "Motion MP4 Studio", icon: Film },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setStudioMode(m.id)}
                className={`px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  studioMode === m.id
                    ? "bg-[#FF1E1E] text-white"
                    : "bg-theme-card text-theme-muted hover:text-theme-main"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-theme-muted">
          All 4 formats unlocked · Official vector brand lockup
        </span>
      </div>

      {/* Post Switcher & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-theme-card border border-theme-main rounded-xl px-4 py-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <label htmlFor="workshop-post-select" className="text-xs font-medium text-theme-muted shrink-0">
            Post
          </label>
          <select
            id="workshop-post-select"
            value={activeItem.id}
            onChange={(e) => onSelectItem(e.target.value)}
            className="text-xs font-semibold bg-theme-elevated border border-theme-main rounded-lg px-3 py-2 text-theme-main min-w-0 flex-1 max-w-lg"
          >
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.title} ({STATUS_LABEL[it.status]})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={runningQc}
            onClick={handleRunQc}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>{runningQc ? "Checking…" : "Run 10-Check QC"}</span>
          </button>
          {canMutate && (
            <>
              <button
                type="button"
                disabled={generatingVisual}
                onClick={handleGenerateVisual}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#FF1E1E]" />
                <span>{generatingVisual ? "Generating…" : "AI Visual"}</span>
              </button>
              <button
                type="button"
                disabled={autoPreparing}
                onClick={handleAutoPrepare}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {autoPreparing ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FF1E1E]" /> : <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />}
                <span>{autoPreparing ? "Preparing…" : "Auto-Prepare Copy"}</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={downloading}
            onClick={() => handleDownloadPng(false)}
            className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? "Exporting…" : `Download ${FORMAT_SHORT[selectedFormat]}`}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <p className={`text-xs font-medium px-1 ${feedback.tone === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-theme-muted"}`}>
          {feedback.text}
        </p>
      )}

      {/* Main Two-Column Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Live Poster Preview — ALL 4 Formats Unlocked */}
        <div className="xl:col-span-5 bg-theme-card border border-theme-main rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Export format">
            {ALL_FORMAT_ORDER.map((fmt) => {
              const active = fmt === selectedFormat;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`px-2.5 py-1.5 text-[11px] font-mono rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? "bg-[#FF1E1E] text-white font-bold"
                      : "border border-theme-main text-theme-muted hover:text-theme-main bg-theme-elevated/40"
                  }`}
                >
                  {FORMAT_SHORT[fmt]}
                </button>
              );
            })}
          </div>

          <div className="bg-[#080808] rounded-lg p-2 flex items-center justify-center min-h-[340px]">
            <AuthMarketingImg
              itemId={activeItem.id}
              format={selectedFormat}
              safeZones={showSafeZones}
              cacheKey={`${activeItem.updatedAt}_${previewBump}_${activeItem.headline}_${activeItem.cta}_${selectedFormat}_${showSafeZones ? 1 : 0}_${activeItem.themeOverride || ""}`}
              alt={activeItem.title}
              className="max-h-[440px] w-auto max-w-full rounded object-contain"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-theme-muted pt-1 border-t border-theme-main/60 tabular-nums">
            <span className="font-mono">
              {fmtMeta.width}×{fmtMeta.height}px ({fmtMeta.ratio})
            </span>
            <button
              type="button"
              onClick={() => setShowSafeZones((v) => !v)}
              className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                showSafeZones ? "text-[#FF1E1E]" : "hover:text-theme-main"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showSafeZones ? "Hide Safe Zones" : "Show Safe Zones"}</span>
            </button>
          </div>
        </div>

        {/* RIGHT: Copy Editor, QC Report & Share Handoff */}
        <div className="xl:col-span-7 space-y-5">
          <section className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-theme-main/60 pb-3">
              <div className="min-w-0">
                <p className="text-[11px] text-theme-muted">
                  {FRANCHISE_SHORT[activeItem.franchise]} ·{" "}
                  <span className="tabular-nums">{formatShortDate(activeItem.plannedDate)}</span> ·{" "}
                  <span className={isPosted ? "text-emerald-500 font-medium" : "text-theme-main"}>
                    {STATUS_LABEL[activeItem.status]}
                  </span>
                </p>
                <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-theme-main mt-1 leading-snug">
                  {activeItem.headline || activeItem.title}
                </h3>
              </div>
              {canMutate && (
                <button
                  type="button"
                  onClick={() => setEditingCopy((v) => !v)}
                  className="text-xs font-medium text-theme-muted hover:text-theme-main inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{editingCopy ? "Done editing" : "Edit design & text"}</span>
                </button>
              )}
            </div>

            {!editingCopy ? (
              <div className="space-y-4 text-sm">
                {activeItem.hook && <p className="text-xs font-semibold text-[#FF1E1E]">{activeItem.hook}</p>}
                <div className="whitespace-pre-line text-xs leading-relaxed text-theme-main bg-theme-elevated/40 border border-theme-main/70 rounded-lg p-4">
                  {activeItem.caption || activeItem.mainMessage}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-theme-muted">
                  <span><strong className="text-theme-main">CTA:</strong> {activeItem.cta}</span>
                  <span>·</span>
                  <span className="font-mono text-[11px] truncate max-w-[260px]">{shareUrl}</span>
                </div>
                {hashtagsLine && <p className="text-xs text-theme-muted break-words">{hashtagsLine}</p>}
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold text-theme-main">Visual Theme</span>
                    <select
                      value={form.themeOverride || "default"}
                      onChange={(e) => setForm({ ...form, themeOverride: e.target.value as any })}
                      className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                    >
                      <option value="default">Auto (Family)</option>
                      <option value="obsidian">Obsidian</option>
                      <option value="paper">Warm Ivory</option>
                      <option value="red">Signal Red</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-theme-main">Design Family</span>
                    <select
                      value={form.compositionSignature?.designFamily || "future_technology"}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          compositionSignature: {
                            ...(form.compositionSignature || activeItem.compositionSignature),
                            designFamily: e.target.value as MarketingDesignFamilyId,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                    >
                      {designFamilies.map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-theme-main">Accent Hex (opt)</span>
                    <input
                      value={form.accentOverride || ""}
                      onChange={(e) => setForm({ ...form, accentOverride: e.target.value })}
                      placeholder="#FF1E1E"
                      className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main font-mono"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Poster Headline</span>
                  <input
                    value={form.headline || ""}
                    onChange={(e) => setForm({ ...form, headline: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main font-semibold"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Hook</span>
                  <input
                    value={form.hook || ""}
                    onChange={(e) => setForm({ ...form, hook: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Supporting Line on Graphic</span>
                  <textarea
                    rows={2}
                    value={form.supportingCopy || ""}
                    onChange={(e) => setForm({ ...form, supportingCopy: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Social Caption</span>
                  <textarea
                    rows={4}
                    value={form.caption || ""}
                    onChange={(e) => setForm({ ...form, caption: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main leading-relaxed"
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-semibold text-theme-main">CTA Button Text</span>
                    <input
                      value={form.cta || ""}
                      onChange={(e) => setForm({ ...form, cta: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-theme-main">Destination Path</span>
                    <input
                      value={form.suggestedDestination || ""}
                      onChange={(e) => setForm({ ...form, suggestedDestination: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main font-mono"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Hashtags</span>
                  <input
                    value={hashtagsText}
                    onChange={(e) => setHashtagsText(e.target.value)}
                    placeholder="#KeedoHub #IndependentArtists"
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingCopy(false)}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="px-4 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "Saving…" : "Save & Re-render"}</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 10-Check Quality Control Report */}
          {qcReport && (
            <section className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-theme-main/60 pb-2">
                <span className="font-bold text-theme-main inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  10-Check Quality Control ({qcReport.passedCount}/{qcReport.totalCount})
                </span>
                <span className={`font-mono uppercase text-[10px] font-bold ${
                  qcReport.overallStatus === "pass"
                    ? "text-emerald-500"
                    : qcReport.overallStatus === "needs_attention"
                    ? "text-amber-500"
                    : "text-[#FF1E1E]"
                }`}>
                  {qcReport.overallStatus.replace(/_/g, " ")}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {qcReport.checks.map((ck) => (
                  <div key={ck.id} className="border border-theme-main/70 rounded-lg px-3 py-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-theme-main">{ck.label}</p>
                      <p className="text-[11px] text-theme-muted">{ck.detail}</p>
                    </div>
                    <span className={`font-mono text-[10px] uppercase shrink-0 ${
                      ck.status === "pass"
                        ? "text-emerald-500"
                        : ck.status === "warning"
                        ? "text-amber-500"
                        : "text-[#FF1E1E]"
                    }`}>
                      {ck.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Direct Share & Workflow Actions */}
          <section className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-theme-main">Manual Share &amp; Approval</h4>
              <div className="flex items-center gap-2">
                <a href={fbHref} target="_blank" rel="noopener noreferrer" onClick={() => copyToClipboard(fullShareText, "fb", "Copied caption for Facebook.")} className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs font-semibold hover:bg-theme-elevated">FB</a>
                <a href={xHref} target="_blank" rel="noopener noreferrer" onClick={() => copyToClipboard(fullShareText, "x", "Copied caption for X.")} className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs font-semibold hover:bg-theme-elevated">X</a>
                <a href={waHref} target="_blank" rel="noopener noreferrer" onClick={() => copyToClipboard(fullShareText, "wa", "Copied caption for WhatsApp.")} className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs font-semibold hover:bg-theme-elevated">WhatsApp</a>
                <button type="button" onClick={handleNativeShare} className="px-2.5 py-1.5 rounded-lg border border-theme-main text-xs font-semibold hover:bg-theme-elevated inline-flex items-center gap-1 cursor-pointer">
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-theme-main/60">
              <button
                type="button"
                onClick={() => copyToClipboard(fullShareText, "copy_all", "Caption, hashtags & link copied.")}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated text-theme-main inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === "copy_all" ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === "copy_all" ? "Copied" : "Copy Caption & Hashtags"}</span>
              </button>

              {canMutate && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeItem.status !== "in_review" && activeItem.status !== "approved" && activeItem.status !== "published" && (
                    <button
                      type="button"
                      onClick={() => onTransitionStatus(activeItem.id, "in_review", { note: "Sent for human review" })}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-amber-500/40 text-amber-500 cursor-pointer"
                    >
                      Submit for Review
                    </button>
                  )}
                  {activeItem.status !== "approved" && activeItem.status !== "published" && (
                    <button
                      type="button"
                      onClick={() => onTransitionStatus(activeItem.id, "approved", { note: "Approved in Creative Workshop" })}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                  {!activeItem.isStarterSeed && (
                    <button
                      type="button"
                      onClick={() => onDeleteItem(activeItem.id)}
                      className="px-2.5 py-2 text-xs text-theme-muted hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
