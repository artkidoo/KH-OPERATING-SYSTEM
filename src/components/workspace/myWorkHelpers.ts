/**
 * Shared pure helpers for KeedoHub My Work (Work Desk & Library).
 * Strictly read-only derivations from existing workspace records —
 * never invents progress percentages, versions, or delivery statuses.
 */
import { isReleaseOwnedAsset } from "../../utils/assetOwnership";

export type WorkLifecycleTone = "neutral" | "amber" | "red" | "emerald" | "sky";

export interface WorkStageInfo {
  stepIndex: number; // 1..5
  totalSteps: number; // 5
  stageLabel: string;
  statusLabel: string;
  progressPct: number;
  tone: WorkLifecycleTone;
  needsAttention: boolean;
  isComplete: boolean;
}

export type LibraryMediaType =
  | "artwork"
  | "social"
  | "motion"
  | "photo"
  | "audio"
  | "document"
  | "other";

export type LibraryOriginKind = "studio_deliverable" | "presence_studio" | "direct_upload";

export function formatShortDate(raw?: string | null): string | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatStatusLabel(raw?: string | null): string {
  return String(raw || "Active")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatFileSize(bytes?: number | null): string | null {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Canonical filter for My Work → Work Desk & Work Desk Approvals Room.
 * Excludes release-owned work (owned by Releases Launch Room) and ongoing
 * Artist Presence Studio / evergreen content work (owned by Artist Presence Studio).
 */
export function isNonReleaseWorkJob(job: any): boolean {
  if (!job || typeof job !== "object") return false;
  if (job.releaseId) return false;
  if (job.metadata?.evergreenEngine) return false;
  if (job.metadata?.contentStudio) return false;
  if (job.metadata?.source === "release_campaign_kit") return false;
  return true;
}

export function isNonReleaseLibraryAsset(asset: any): boolean {
  if (!asset || typeof asset !== "object") return false;
  if (asset.archived === true) return false;
  if (asset.supersededByAssetId) return false;
  return !isReleaseOwnedAsset(asset);
}

/**
 * Maps genuine request/job lifecycle statuses to a 5-stage progress model.
 * Uses only documented KeedoHub lifecycle values.
 */
export function computeWorkStage(rawStatus?: string | null): WorkStageInfo {
  const s = String(rawStatus || "SUBMITTED").toUpperCase();

  if (s === "CANCELLED") {
    return {
      stepIndex: 0,
      totalSteps: 5,
      stageLabel: "Cancelled",
      statusLabel: "Cancelled",
      progressPct: 0,
      tone: "neutral",
      needsAttention: false,
      isComplete: true,
    };
  }

  if (s === "AWAITING_CLARIFICATION" || s === "CLARIFICATION_REQUESTED") {
    return {
      stepIndex: 1,
      totalSteps: 5,
      stageLabel: "Brief",
      statusLabel: "Input needed",
      progressPct: 20,
      tone: "amber",
      needsAttention: true,
      isComplete: false,
    };
  }

  if (s === "SUBMITTED" || s === "NEW" || s === "PENDING") {
    return {
      stepIndex: 1,
      totalSteps: 5,
      stageLabel: "Brief",
      statusLabel: "Submitted",
      progressPct: 20,
      tone: "neutral",
      needsAttention: false,
      isComplete: false,
    };
  }

  if (s === "TRIAGED" || s === "REVIEWING" || s === "ACCEPTED" || s === "ASSIGNED") {
    return {
      stepIndex: 2,
      totalSteps: 5,
      stageLabel: "In review",
      statusLabel: formatStatusLabel(s),
      progressPct: 40,
      tone: "neutral",
      needsAttention: false,
      isComplete: false,
    };
  }

  if (
    s === "APPROVED_FOR_PRODUCTION" ||
    s === "IN_PRODUCTION" ||
    s === "IN-PROGRESS" ||
    s === "IN_PROGRESS" ||
    s === "ACTIVE" ||
    s === "INTERNAL_QC" ||
    s === "INTERNAL_REVIEW" ||
    s === "BLOCKED"
  ) {
    return {
      stepIndex: 3,
      totalSteps: 5,
      stageLabel: "In studio",
      statusLabel: s === "BLOCKED" ? "On hold" : s === "INTERNAL_QC" || s === "INTERNAL_REVIEW" ? "Quality check" : "In production",
      progressPct: 60,
      tone: s === "BLOCKED" ? "red" : "sky",
      needsAttention: false,
      isComplete: false,
    };
  }

  if (s === "REVISION" || s === "REVISION_REQUESTED") {
    return {
      stepIndex: 4,
      totalSteps: 5,
      stageLabel: "Your review",
      statusLabel: "Revision active",
      progressPct: 80,
      tone: "red",
      needsAttention: true,
      isComplete: false,
    };
  }

  if (s === "CLIENT_REVIEW" || s === "IN_REVIEW") {
    return {
      stepIndex: 4,
      totalSteps: 5,
      stageLabel: "Your review",
      statusLabel: "Awaiting approval",
      progressPct: 80,
      tone: "amber",
      needsAttention: true,
      isComplete: false,
    };
  }

  if (
    s === "APPROVED" ||
    s === "FINAL_APPROVAL" ||
    s === "READY_FOR_DELIVERY" ||
    s === "DELIVERY" ||
    s === "LIBRARY" ||
    s === "DELIVERED" ||
    s === "COMPLETED"
  ) {
    return {
      stepIndex: 5,
      totalSteps: 5,
      stageLabel: "Delivered",
      statusLabel: s === "COMPLETED" ? "Completed" : s === "APPROVED" ? "Approved" : "Delivered",
      progressPct: 100,
      tone: "emerald",
      needsAttention: false,
      isComplete: true,
    };
  }

  return {
    stepIndex: 1,
    totalSteps: 5,
    stageLabel: formatStatusLabel(s),
    statusLabel: formatStatusLabel(s),
    progressPct: 20,
    tone: "neutral",
    needsAttention: false,
    isComplete: false,
  };
}

export function isSafeAssetUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^blob:/i.test(trimmed)) return true;
  if (/^data:(image\/(png|jpeg|jpg|webp|gif|svg\+xml)|audio\/|video\/|application\/pdf);/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function resolveLibraryMediaKind(asset: any): "image" | "video" | "audio" | "document" | "other" {
  const url = typeof asset?.url === "string" ? asset.url.trim().toLowerCase() : "";
  const mime = typeof asset?.mimeType === "string" ? asset.mimeType.trim().toLowerCase() : "";
  const cat = String(asset?.category || asset?.type || "").toLowerCase();

  if (url.startsWith("data:image/")) return "image";
  if (url.startsWith("data:video/")) return "video";
  if (url.startsWith("data:audio/")) return "audio";
  if (url.startsWith("data:application/pdf")) return "document";

  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.includes("pdf") || mime.includes("document")) return "document";
  if (mime.startsWith("image/")) return "image";

  const cleanPath = url.split("#")[0].split("?")[0];
  if (/\.(mp4|webm|mov|m4v)$/.test(cleanPath)) return "video";
  if (/\.(mp3|wav|ogg|m4a|aac|flac)$/.test(cleanPath)) return "audio";
  if (/\.pdf$/.test(cleanPath)) return "document";
  if (/\.(png|jpe?g|webp|gif|svg|avif)$/.test(cleanPath)) return "image";

  if (cat === "motion" || cat === "video") return "video";
  if (cat === "audio") return "audio";
  if (cat === "document" || cat === "epk" || cat === "presentation") return "document";
  if (["artwork", "cover", "photo", "image", "brand", "social", "marketing", "graphics"].includes(cat)) {
    return "image";
  }
  return "other";
}

export function classifyLibraryMediaType(asset: any): LibraryMediaType {
  const mediaKind = resolveLibraryMediaKind(asset);
  const cat = String(asset?.category || asset?.type || "").toLowerCase();
  const tags = Array.isArray(asset?.tags)
    ? asset.tags.map((t: any) => String(t).toLowerCase())
    : [];

  if (mediaKind === "video") return "motion";
  if (mediaKind === "audio") return "audio";
  if (mediaKind === "document") return "document";

  if (
    cat === "social" ||
    cat === "marketing" ||
    cat === "promo" ||
    tags.some((t: string) => t.includes("social") || t.includes("promo") || t.includes("story") || t.includes("carousel"))
  ) {
    return "social";
  }
  if (
    cat === "photo" ||
    cat === "photography" ||
    cat === "press_photo" ||
    tags.some((t: string) => t.includes("photo") || t.includes("portrait") || t.includes("press shot"))
  ) {
    return "photo";
  }
  if (mediaKind === "image") return "artwork";
  return "other";
}

export function mediaTypeDisplayLabel(type: LibraryMediaType): string {
  switch (type) {
    case "artwork":
      return "Artwork";
    case "social":
      return "Social & Promo";
    case "motion":
      return "Motion & Video";
    case "photo":
      return "Photos";
    case "audio":
      return "Audio";
    case "document":
      return "Documents";
    default:
      return "Files";
  }
}

export function resolveAssetVersionLabel(asset: any): string | null {
  const raw =
    asset?.metadata?.versionNumber ??
    asset?.metadata?.version ??
    asset?.versionNumber ??
    asset?.version;
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return `v${raw}`;
  }
  const str = String(raw).trim();
  if (!str) return null;
  return /^v?\d+(\.\d+)?$/i.test(str) ? (str.startsWith("v") || str.startsWith("V") ? `v${str.slice(1)}` : `v${str}`) : str;
}

export function resolveAssetOriginKind(asset: any, hasOriginatingRequest: boolean): LibraryOriginKind {
  const meta = asset?.metadata && typeof asset.metadata === "object" ? asset.metadata : {};
  const source = String(meta.source || "").toLowerCase();
  if (meta.evergreenEngine || meta.contentStudio || source.includes("content_studio") || source.includes("presence")) {
    return "presence_studio";
  }
  if (
    hasOriginatingRequest ||
    meta.productionJobId ||
    meta.deliveredAt ||
    source === "production_delivery" ||
    asset?.assetKind === "deliverable"
  ) {
    return "studio_deliverable";
  }
  return "direct_upload";
}

export function originKindLabel(kind: LibraryOriginKind): string {
  switch (kind) {
    case "studio_deliverable":
      return "Studio deliverable";
    case "presence_studio":
      return "Presence Studio";
    default:
      return "Direct upload";
  }
}

export function inferDownloadFilename(asset: any): string {
  const base = String(asset?.name || asset?.title || "keedohub-asset")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-");
  if (/\.[a-zA-Z0-9]{2,5}$/.test(base)) return base;

  const url = typeof asset?.url === "string" ? asset.url.trim().split("#")[0].split("?")[0] : "";
  const urlExtMatch = url.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (urlExtMatch) return `${base}.${urlExtMatch[1].toLowerCase()}`;

  const mime = String(asset?.mimeType || "").toLowerCase();
  if (mime.includes("png")) return `${base}.png`;
  if (mime.includes("jpeg") || mime.includes("jpg")) return `${base}.jpg`;
  if (mime.includes("webp")) return `${base}.webp`;
  if (mime.includes("mp4")) return `${base}.mp4`;
  if (mime.includes("mpeg")) return `${base}.mp3`;
  if (mime.includes("wav")) return `${base}.wav`;
  if (mime.includes("pdf")) return `${base}.pdf`;
  return base;
}

export function extractFileExtension(asset: any): string {
  const explicit = typeof asset?.fileExtension === "string" ? asset.fileExtension.replace(/^\./, "").trim() : "";
  if (explicit) return explicit.toUpperCase();
  const inferred = inferDownloadFilename(asset);
  const parts = inferred.split(".");
  if (parts.length > 1) return parts[parts.length - 1].toUpperCase();
  const mime = String(asset?.mimeType || "");
  if (mime.includes("/")) return mime.split("/")[1].split("+")[0].toUpperCase();
  return "FILE";
}
