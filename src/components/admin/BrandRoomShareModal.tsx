import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  Layers,
  Share2,
  X,
  Calendar,
  AlertCircle,
} from "lucide-react";
import type {
  BrandRoomBrandKit,
  BrandRoomFormatMeta,
  BrandRoomPaletteMeta,
} from "../../types";
import {
  BrandRoomArtboard,
  BrandRoomRenderSpec,
  downloadBrandRoomJpeg,
  downloadBrandRoomPdf,
  downloadBrandRoomPng,
  downloadBrandRoomSvg,
} from "./brandRoomRenderer";

interface BrandRoomShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  assetId?: string | null;
  title: string;
  spec: BrandRoomRenderSpec;
  format: BrandRoomFormatMeta;
  palette: BrandRoomPaletteMeta;
  brandKit: BrandRoomBrandKit;
  caption: string;
  hashtags: string[];
  altText?: string;
  canMutate: boolean;
  onRecordExport?: (
    kind: "png" | "jpeg" | "svg" | "pdf" | "copy_pack"
  ) => Promise<void> | void;
  onRecordPublication?: (payload: {
    platform: string;
    status: "scheduled_manual" | "published_manual";
    scheduledFor?: string;
    publishedUrl?: string;
    notes?: string;
  }) => Promise<void> | void;
}

export const BrandRoomShareModal: React.FC<BrandRoomShareModalProps> = ({
  isOpen,
  onClose,
  assetId,
  title,
  spec,
  format,
  palette,
  brandKit,
  caption,
  hashtags,
  altText,
  canMutate,
  onRecordExport,
  onRecordPublication,
}) => {
  const [busyKind, setBusyKind] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "info" | "error"; text: string } | null>(null);

  const [logPlatform, setLogPlatform] = useState<string>(format.channel || "Instagram");
  const [logStatus, setLogStatus] = useState<"published_manual" | "scheduled_manual">("published_manual");
  const [logScheduledFor, setLogScheduledFor] = useState<string>("");
  const [logUrl, setLogUrl] = useState<string>("");
  const [logNotes, setLogNotes] = useState<string>("");
  const [loggingPub, setLoggingPub] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hashtagLine = hashtags.join(" ");
  const fullCopyPack = [
    spec.headline,
    "",
    caption,
    "",
    hashtagLine,
    altText ? `\nAlt Text: ${altText}` : "",
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n")
    .trim();

  const shareTextEncoded = encodeURIComponent(`${spec.headline}\n\n${caption}\n\n${hashtagLine}`);
  const shareUrlRaw = brandKit.websiteUrl || "https://keedohub.com.ng";
  const shareUrlEncoded = encodeURIComponent(shareUrlRaw);
  const supportsWebShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copyField = async (key: string, text: string, label: string, recordPack = false) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
      if (recordPack && onRecordExport) {
        await onRecordExport("copy_pack");
      }
      setFeedback({ type: "success", text: `${label} copied to clipboard.` });
    } catch {
      setFeedback({ type: "error", text: "Clipboard permission unavailable in this browser context." });
    }
  };

  const handleDownload = async (kind: "png" | "jpeg" | "svg" | "pdf") => {
    setBusyKind(kind);
    setFeedback(null);
    try {
      if (kind === "png") {
        await downloadBrandRoomPng(spec, format, palette, title, brandKit);
      } else if (kind === "jpeg") {
        await downloadBrandRoomJpeg(spec, format, palette, title, brandKit);
      } else if (kind === "svg") {
        downloadBrandRoomSvg(spec, format, palette, title, brandKit);
      } else {
        await downloadBrandRoomPdf(spec, format, palette, title, brandKit);
      }
      if (onRecordExport) {
        await onRecordExport(kind);
      }
      setFeedback({
        type: "success",
        text: `Downloaded ${kind.toUpperCase()} (${format.width}×${format.height}px) for ${format.channel}.`,
      });
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || `Failed to export ${kind.toUpperCase()}.` });
    } finally {
      setBusyKind(null);
    }
  };

  const handleNativeShare = async () => {
    if (!supportsWebShare) {
      await copyField("pack", fullCopyPack, "Full copy pack", true);
      return;
    }
    try {
      await navigator.share({
        title: spec.headline,
        text: fullCopyPack,
        url: shareUrlRaw,
      });
      setFeedback({ type: "success", text: "Shared via device share sheet." });
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setFeedback({
          type: "info",
          text: "Native device share cancelled or unavailable; use Copy Pack or direct links below.",
        });
      }
    }
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !onRecordPublication) return;
    setLoggingPub(true);
    setFeedback(null);
    try {
      await onRecordPublication({
        platform: logPlatform,
        status: logStatus,
        scheduledFor: logScheduledFor || undefined,
        publishedUrl: logUrl || undefined,
        notes: logNotes || undefined,
      });
      setLogUrl("");
      setLogNotes("");
      setFeedback({ type: "success", text: `Logged ${logPlatform} distribution record.` });
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Failed to log publication record." });
    } finally {
      setLoggingPub(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share and export Brand Room creative asset"
    >
      <div
        className="w-full max-w-4xl rounded-2xl border border-theme-main bg-theme-card shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-theme-main flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-theme-muted">
              <span className="text-red-500 font-bold uppercase">Brand Room Distribution Kit</span>
              <span>·</span>
              <span>{format.channel}</span>
              <span>·</span>
              <span className="tabular-nums">
                {format.width}×{format.height}px
              </span>
            </div>
            <h3 className="text-base font-bold text-theme-main truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-theme-main text-theme-muted hover:text-theme-main cursor-pointer"
            aria-label="Close distribution kit"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 max-h-[82vh] overflow-y-auto">
          {/* Left: Preview + Direct Exports */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-theme-main bg-[#07080A] p-4 flex items-center justify-center">
              <div
                className="w-full rounded overflow-hidden border border-white/10 shadow-xl"
                style={{
                  maxWidth:
                    format.aspectRatio === "9:16"
                      ? "180px"
                      : format.height > format.width
                      ? "240px"
                      : "340px",
                }}
              >
                <BrandRoomArtboard
                  spec={spec}
                  format={format}
                  palette={palette}
                  brandKit={brandKit}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                Download Artwork Files
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!!busyKind}
                  onClick={() => void handleDownload("png")}
                  className="px-3 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileImage className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{busyKind === "png" ? "Rendering..." : "PNG Raster"}</span>
                </button>
                <button
                  type="button"
                  disabled={!!busyKind}
                  onClick={() => void handleDownload("jpeg")}
                  className="px-3 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                  <span>{busyKind === "jpeg" ? "Rendering..." : "JPEG Social"}</span>
                </button>
                <button
                  type="button"
                  disabled={!!busyKind}
                  onClick={() => void handleDownload("svg")}
                  className="px-3 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span>Master SVG</span>
                </button>
                <button
                  type="button"
                  disabled={!!busyKind}
                  onClick={() => void handleDownload("pdf")}
                  className="px-3 py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5 text-rose-400" />
                  <span>Print PDF</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Copy Pack, Honest Social Handoff, Manual Log */}
          <div className="lg:col-span-7 space-y-4">
            {feedback && (
              <div
                className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                  feedback.type === "error"
                    ? "bg-rose-950/30 border-rose-500/40 text-rose-200"
                    : feedback.type === "success"
                    ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
                    : "bg-sky-950/30 border-sky-500/40 text-sky-200"
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Caption + Copy Pack */}
            <div className="rounded-xl border border-theme-main bg-theme-main/30 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                  Ready-to-Post Copy Pack
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyField("pack", fullCopyPack, "Full Copy Pack", true)}
                    className="px-2.5 py-1 rounded-lg bg-theme-accent text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === "pack" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="px-2.5 py-1 rounded-lg border border-theme-main bg-theme-elevated text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{supportsWebShare ? "Device Share" : "Copy Share Text"}</span>
                  </button>
                </div>
              </div>

              <div className="text-xs text-theme-main whitespace-pre-wrap bg-theme-input border border-theme-main rounded-lg p-3 max-h-36 overflow-y-auto leading-relaxed">
                {fullCopyPack}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyField("caption", caption, "Caption")}
                  className="px-2.5 py-1 rounded-lg border border-theme-main text-[11px] font-medium text-theme-muted hover:text-theme-main cursor-pointer"
                >
                  {copiedKey === "caption" ? "Copied Caption ✓" : "Copy Caption Only"}
                </button>
                <button
                  type="button"
                  onClick={() => void copyField("tags", hashtagLine, "Hashtags")}
                  className="px-2.5 py-1 rounded-lg border border-theme-main text-[11px] font-medium text-theme-muted hover:text-theme-main cursor-pointer"
                >
                  {copiedKey === "tags" ? "Copied Hashtags ✓" : "Copy Hashtags"}
                </button>
                {altText && (
                  <button
                    type="button"
                    onClick={() => void copyField("alt", altText, "Alt Text")}
                    className="px-2.5 py-1 rounded-lg border border-theme-main text-[11px] font-medium text-theme-muted hover:text-theme-main cursor-pointer"
                  >
                    {copiedKey === "alt" ? "Copied Alt Text ✓" : "Copy Alt Text"}
                  </button>
                )}
              </div>
            </div>

            {/* Honest Manual Social Compose Intents */}
            <div className="rounded-xl border border-theme-main bg-theme-main/30 p-3.5 space-y-2.5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                  Manual Social Channel Handoffs
                </div>
                <p className="text-[11px] text-theme-muted mt-0.5">
                  Direct social API OAuth auto-posting is not configured. Download PNG/JPEG above and open a pre-filled composer in a new tab:
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <a
                  href={`https://wa.me/?text=${shareTextEncoded}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-theme-main bg-theme-card hover:border-emerald-500/50 text-xs font-semibold text-theme-main flex items-center justify-between gap-1"
                >
                  <span>WhatsApp</span>
                  <ExternalLink className="w-3 h-3 text-emerald-400" />
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${shareTextEncoded}&url=${shareUrlEncoded}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-theme-main bg-theme-card hover:border-sky-500/50 text-xs font-semibold text-theme-main flex items-center justify-between gap-1"
                >
                  <span>X / Twitter</span>
                  <ExternalLink className="w-3 h-3 text-sky-400" />
                </a>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${shareUrlEncoded}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-theme-main bg-theme-card hover:border-blue-500/50 text-xs font-semibold text-theme-main flex items-center justify-between gap-1"
                >
                  <span>LinkedIn</span>
                  <ExternalLink className="w-3 h-3 text-blue-400" />
                </a>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrlEncoded}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-theme-main bg-theme-card hover:border-indigo-500/50 text-xs font-semibold text-theme-main flex items-center justify-between gap-1"
                >
                  <span>Facebook</span>
                  <ExternalLink className="w-3 h-3 text-indigo-400" />
                </a>
              </div>
            </div>

            {/* Log Manual Publication / Schedule */}
            {canMutate && assetId && onRecordPublication ? (
              <form
                onSubmit={handleSaveLog}
                className="rounded-xl border border-theme-main bg-theme-main/30 p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
                  <Calendar className="w-3.5 h-3.5 text-theme-accent" />
                  <span>Log Schedule or Published Post URL</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={logPlatform}
                    onChange={(e) => setLogPlatform(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="Instagram Stories">Instagram Stories</option>
                    <option value="X / Twitter">X / Twitter</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Facebook">Facebook</option>
                    <option value="TikTok">TikTok</option>
                    <option value="YouTube">YouTube</option>
                    <option value="WhatsApp Status">WhatsApp Status</option>
                  </select>
                  <select
                    value={logStatus}
                    onChange={(e) => setLogStatus(e.target.value as "published_manual" | "scheduled_manual")}
                    className="px-2.5 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                  >
                    <option value="published_manual">Published Manually</option>
                    <option value="scheduled_manual">Scheduled in Meta/Buffer</option>
                  </select>
                </div>
                {logStatus === "scheduled_manual" && (
                  <input
                    type="datetime-local"
                    value={logScheduledFor}
                    onChange={(e) => setLogScheduledFor(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="url"
                    value={logUrl}
                    onChange={(e) => setLogUrl(e.target.value)}
                    placeholder="https://instagram.com/p/..."
                    className="px-2.5 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                  <input
                    type="text"
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder="Notes (UTM / campaign)"
                    className="px-2.5 py-1.5 rounded-lg bg-theme-input border border-theme-main text-xs text-theme-main"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={loggingPub}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {loggingPub ? "Logging..." : "Log Distribution Record"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="text-[11px] text-theme-muted px-1">
                Save this asset draft in Studio Canvas to enable export tracking and publication history logs.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
