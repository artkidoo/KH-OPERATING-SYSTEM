import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Pencil,
  RefreshCw,
  Save,
  Share2,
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
  MarketingSimilarityWarning,
} from "../../../types";
import { AuthMarketingImg } from "./AuthMarketingImg";
import {
  FORMAT_SHORT,
  FRANCHISE_SHORT,
  LOCKED_FORMAT_ORDER,
  STATUS_LABEL,
  formatShortDate,
  triggerBlobDownload,
} from "./marketingHelpers";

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

const DEFAULT_FORMAT: MarketingPlatformFormat = "fb_feed_1x1";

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
  canMutate,
  onSaveItem,
  onTransitionStatus,
  onDeleteItem,
  onItemReplaced,
}) => {
  const activeItem = items.find((i) => i.id === activeItemId) || items[0] || null;

  const [form, setForm] = useState<Partial<MarketingContentItemRecord>>({});
  const [hashtagsText, setHashtagsText] = useState("");
  const [editingCopy, setEditingCopy] = useState(false);
  const [previewBump, setPreviewBump] = useState(0);
  const [saving, setSaving] = useState(false);
  const [autoPreparing, setAutoPreparing] = useState(false);
  const [downloading, setDownloading] = useState(false);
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
    });
    setHashtagsText((activeItem.hashtags || []).join(" "));
    setEditingCopy(false);
    setFeedback(null);
  }, [activeItem?.id, activeItem?.updatedAt]);

  if (!activeItem) {
    return (
      <div className="border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
        Select or create a marketing post to open the studio.
      </div>
    );
  }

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
    if (!activeItem) return;
    setDownloading(true);
    try {
      const blob = await api.khMarketing.fetchRenderBlob(activeItem.id, {
        format: DEFAULT_FORMAT,
        safeZones: false,
        download: true,
      });
      const safeName = activeItem.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48);
      triggerBlobDownload(blob, `${safeName}_fb_1x1.png`);
      if (!silent) {
        setFeedback({ text: "Downloaded FB 1:1 (1080×1080) PNG.", tone: "ok" });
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
        format: DEFAULT_FORMAT,
        safeZones: false,
      });
      const file = new File(
        [blob],
        `${activeItem.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}_fb_1x1.png`,
        { type: "image/png" }
      );
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: activeItem.headline || activeItem.title,
          text: fullShareText,
          files: [file],
        });
        setFeedback({ text: "Shared via device share sheet.", tone: "ok" });
        return;
      }
      await navigator.share({
        title: activeItem.headline || activeItem.title,
        text: fullShareText,
        url: shareUrl,
      });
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
            ? "Auto-prepared fresh copy with AI and updated the FB 1:1 poster."
            : "Auto-prepared fresh copy (demo preset) and updated the FB 1:1 poster.",
        tone: "ok",
      });
    } catch (err: any) {
      setFeedback({ text: err?.message || "Auto-prepare failed.", tone: "info" });
    } finally {
      setAutoPreparing(false);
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
        preferredFormat: DEFAULT_FORMAT,
        hashtags: parsedHashtags,
      });
      setPreviewBump((n) => n + 1);
      setEditingCopy(false);
      setFeedback({ text: "Saved changes and re-rendered FB 1:1 poster.", tone: "ok" });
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
  const igHref = "https://www.instagram.com/";
  const tiktokHref = "https://www.tiktok.com/upload";

  return (
    <div className="space-y-5">
      {/* Top Post Switcher & Primary Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-theme-card border border-theme-main rounded-xl px-4 py-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <label
            htmlFor="workshop-post-select"
            className="text-xs font-medium text-theme-muted shrink-0"
          >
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
                {it.title} ({it.status === "published" ? "Posted" : "Ready"})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canMutate && (
            <button
              type="button"
              disabled={autoPreparing}
              onClick={handleAutoPrepare}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {autoPreparing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FF1E1E]" />
              ) : (
                <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />
              )}
              <span>{autoPreparing ? "Preparing…" : "Auto-Prepare Copy"}</span>
            </button>
          )}
          <button
            type="button"
            disabled={downloading}
            onClick={() => handleDownloadPng(false)}
            className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? "Exporting…" : "Download FB 1:1 PNG"}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <p
          className={`text-xs font-medium px-1 ${
            feedback.tone === "ok"
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-theme-muted"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Main Two-Column Ready-to-Share Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: FB 1:1 Poster Preview + Format Lock Bar */}
        <div className="xl:col-span-5 bg-theme-card border border-theme-main rounded-xl p-4 space-y-4">
          {/* Format Selector: FB 1:1 FIRST & ONLY UNLOCKED */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Export format">
            {LOCKED_FORMAT_ORDER.map((fmt) => {
              const isUnlocked = fmt === DEFAULT_FORMAT;
              return isUnlocked ? (
                <button
                  key={fmt}
                  type="button"
                  className="px-2.5 py-1.5 text-[11px] font-mono font-bold rounded-md bg-theme-main text-theme-card cursor-default whitespace-nowrap shrink-0"
                  title="Active default export size (1080×1080)"
                >
                  {FORMAT_SHORT[fmt]}
                </button>
              ) : (
                <button
                  key={fmt}
                  type="button"
                  disabled
                  title={`${FORMAT_SHORT[fmt]} is locked — FB 1:1 is the active default export`}
                  className="px-2 py-1.5 text-[11px] font-mono rounded-md border border-theme-main/60 text-theme-muted/60 inline-flex items-center gap-1 cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Lock className="w-2.5 h-2.5" />
                  <span>{FORMAT_SHORT[fmt]}</span>
                </button>
              );
            })}
          </div>

          {/* Square FB 1:1 Hero Vector Canvas */}
          <div className="bg-[#080808] rounded-lg p-2 flex items-center justify-center">
            <div className="w-full max-w-[440px] aspect-square overflow-hidden rounded">
              <AuthMarketingImg
                itemId={activeItem.id}
                format={DEFAULT_FORMAT}
                cacheKey={`${activeItem.updatedAt}_${previewBump}_${activeItem.headline}_${activeItem.cta}_hv3`}
                alt={activeItem.title}
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-theme-muted pt-1 border-t border-theme-main/60 tabular-nums">
            <span className="font-mono">1080×1080px (1:1) · Default</span>
            <span>Other sizes locked</span>
          </div>
        </div>

        {/* RIGHT: Prepared Post Copy + Direct Social Share Handoff */}
        <div className="xl:col-span-7 space-y-5">
          {/* Prepared Post Card (No unnecessary tab switching!) */}
          <section className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-theme-main/60 pb-3">
              <div className="min-w-0">
                <p className="text-[11px] text-theme-muted">
                  {FRANCHISE_SHORT[activeItem.franchise]}
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{formatShortDate(activeItem.plannedDate)}</span>
                  <span aria-hidden="true"> · </span>
                  <span className={isPosted ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-theme-main"}>
                    {isPosted ? "Posted" : "Ready to share"}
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
                  <span>{editingCopy ? "Done editing" : "Edit text"}</span>
                </button>
              )}
            </div>

            {!editingCopy ? (
              <div className="space-y-4 text-sm">
                {activeItem.hook && (
                  <p className="text-xs font-semibold text-[#FF1E1E]">{activeItem.hook}</p>
                )}

                <div className="whitespace-pre-line text-xs leading-relaxed text-theme-main bg-theme-elevated/40 border border-theme-main/70 rounded-lg p-4">
                  {activeItem.caption || activeItem.mainMessage}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-theme-muted">
                  <span>
                    <strong className="text-theme-main">CTA:</strong> {activeItem.cta}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] truncate max-w-[260px]">{shareUrl}</span>
                </div>

                {hashtagsLine && (
                  <p className="text-xs text-theme-muted break-words">{hashtagsLine}</p>
                )}
              </div>
            ) : (
              <div className="space-y-3 text-xs">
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

          {/* Direct Share to Socials Panel */}
          <section className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-extrabold tracking-tight text-theme-main">
                  Share to Social Platforms
                </h4>
                <p className="text-xs text-theme-muted mt-0.5">
                  Tap an icon to copy your caption, download the FB 1:1 PNG for Instagram or TikTok, and open the platform composer. No silent auto-posting.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-2">
              <a
                href={fbHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on Facebook"
                title="Share on Facebook"
                onClick={() => copyToClipboard(fullShareText, "fb", "Copied caption & opened Facebook share.")}
                className="h-10 rounded-xl bg-[#1877F2] text-white inline-flex items-center justify-center hover:opacity-90 transition-opacity"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                  <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.3-1.5 1.6-1.5h1.7V4.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.2H7.5V14h2.7v8h3.3Z" />
                </svg>
              </a>

              <a
                href={xHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on X"
                title="Share on X"
                onClick={() => copyToClipboard(fullShareText, "x", "Copied caption & opened X composer.")}
                className="h-10 rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 inline-flex items-center justify-center hover:opacity-90 transition-opacity"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
                </svg>
              </a>

              <a
                href={igHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on Instagram"
                title="Copy caption, download FB 1:1 PNG & open Instagram"
                onClick={() => {
                  void copyToClipboard(fullShareText, "ig", "Caption copied & FB 1:1 PNG downloaded for Instagram.");
                  void handleDownloadPng(true);
                }}
                className="h-10 rounded-xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white inline-flex items-center justify-center hover:opacity-90 transition-opacity"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                </svg>
              </a>

              <a
                href={tiktokHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on TikTok"
                title="Copy caption, download FB 1:1 PNG & open TikTok"
                onClick={() => {
                  void copyToClipboard(fullShareText, "tt", "Caption copied & FB 1:1 PNG downloaded for TikTok.");
                  void handleDownloadPng(true);
                }}
                className="h-10 rounded-xl border border-theme-main bg-theme-elevated text-theme-main inline-flex items-center justify-center hover:border-[#FF1E1E]/60 transition-colors"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                  <path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
                </svg>
              </a>

              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on WhatsApp"
                title="Share on WhatsApp"
                onClick={() => copyToClipboard(fullShareText, "wa", "Copied text & opened WhatsApp.")}
                className="h-10 rounded-xl bg-[#16A34A] text-white inline-flex items-center justify-center hover:opacity-90 transition-opacity"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                  <path d="M12.04 2a9.93 9.93 0 0 0-8.48 15.14L2 22l5-1.31a9.94 9.94 0 0 0 5.04 1.36h.01c5.48 0 9.95-4.47 9.95-9.95A9.95 9.95 0 0 0 12.04 2Zm5.79 14.12c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1-2.41.26-.29.58-.36.77-.36h.55c.18 0 .42-.07.65.5.24.58.82 2 .89 2.15.07.14.12.31.02.51-.1.2-.15.32-.29.49-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.74 1.22 1.6 1.98 1.1.98 2.02 1.29 2.31 1.43.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.68.79 1.97.94.29.14.48.21.55.34.07.12.07.72-.17 1.4Z" />
                </svg>
              </a>

              <button
                type="button"
                aria-label="More share options"
                title="Open device Share Sheet"
                onClick={handleNativeShare}
                className="h-10 rounded-xl border border-theme-main bg-theme-elevated text-theme-main inline-flex items-center justify-center hover:border-[#FF1E1E]/60 transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-3 border-t border-theme-main/60 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(fullShareText, "copy_all", "Caption, hashtags & link copied.")
                }
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-elevated hover:bg-theme-card text-theme-main inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === "copy_all" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === "copy_all" ? "Copied" : "Copy Caption & Hashtags"}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {canMutate && (
                  <button
                    type="button"
                    onClick={() =>
                      onTransitionStatus(
                        activeItem.id,
                        isPosted ? "approved" : "published",
                        { note: isPosted ? "Returned to Ready to Share" : "Marked as posted to socials" }
                      )
                    }
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isPosted
                        ? "border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                        : "bg-emerald-600 text-white hover:bg-emerald-700"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isPosted ? "Posted · Mark Ready" : "Mark as Posted"}</span>
                  </button>
                )}
                {canMutate && !activeItem.isStarterSeed && (
                  <button
                    type="button"
                    onClick={() => onDeleteItem(activeItem.id)}
                    className="px-2.5 py-2 text-xs font-medium text-theme-muted hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Delete custom draft"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          <p className="text-[11px] text-theme-muted px-1">
            Status: {STATUS_LABEL[activeItem.status]} — posting manually via the buttons above keeps every social account under your direct control.
          </p>
        </div>
      </div>
    </div>
  );
};
