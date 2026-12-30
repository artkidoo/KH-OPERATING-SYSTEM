// Safe studio brief draft persistence & validation helpers.
// Non-sensitive brief fields are kept in sessionStorage while guest authentication completes;
// local file blobs/Data URIs stay strictly in memory for the active browser tab.

export type StudioBriefServiceId =
  | "single_artwork"
  | "full_release_package"
  | "social_content"
  | "lyric_promo"
  | "brand_identity"
  | "motion_visualizer"
  | "press_epk"
  | "custom_request";

export type StudioBriefStep = 1 | 2 | 3 | 4;

export interface PendingBriefAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  category: "image" | "audio" | "document";
  dataUrl: string;
}

export interface StudioBriefDraft {
  idempotencyKey: string;
  step: StudioBriefStep;
  serviceId: StudioBriefServiceId;
  projectId: string;
  releaseId: string;
  sourceAudioAssetId: string;
  title: string;
  idea: string;
  purpose: string;
  releaseFormat: string;
  visualDirectionCue: string;
  coverTextPreference: string;
  platforms: string[];
  outputFormats: string[];
  hookOrLyricFocus: string;
  identityScope: string;
  visualKeywords: string;
  avoidNotes: string;
  pressObjective: string;
  pressHighlights: string;
  deliverableNotes: string;
  timeline: string;
  customDeadline: string;
  referenceUrls: string[];
  attachmentNames: string[];
  updatedAt: string;
}

const BRIEF_DRAFT_STORAGE_KEY = "keedohub_studio_brief_draft_v1";
const MAX_REFERENCE_FILES = 4;
const MAX_REFERENCE_FILE_BYTES = 8 * 1024 * 1024; // 8 MB per reference file

const ALLOWED_REFERENCE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/ogg",
  "audio/aac",
  "audio/mp4",
  "audio/flac",
  "audio/webm",
]);

let inMemoryAttachments: PendingBriefAttachment[] = [];

export function createBriefIdempotencyKey(): string {
  return `sb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyStudioBriefDraft(
  initialService: StudioBriefServiceId = "single_artwork",
  defaults?: { releaseId?: string; projectId?: string; sourceAudioAssetId?: string }
): StudioBriefDraft {
  return {
    idempotencyKey: createBriefIdempotencyKey(),
    step: 1,
    serviceId: initialService,
    projectId: defaults?.projectId || "",
    releaseId: defaults?.releaseId || "",
    sourceAudioAssetId: defaults?.sourceAudioAssetId || "",
    title: "",
    idea: "",
    purpose: "",
    releaseFormat: "Single",
    visualDirectionCue: "",
    coverTextPreference: "Artist name + title on cover",
    platforms: ["Instagram Reels", "TikTok"],
    outputFormats: ["9:16 Vertical", "1:1 Square"],
    hookOrLyricFocus: "",
    identityScope: "Complete Visual Direction",
    visualKeywords: "",
    avoidNotes: "",
    pressObjective: "Editorial & Playlist Pitch",
    pressHighlights: "",
    deliverableNotes: "",
    timeline: "standard",
    customDeadline: "",
    referenceUrls: [],
    attachmentNames: [],
    updatedAt: new Date().toISOString(),
  };
}

export function isValidReferenceUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateBriefReferenceFile(file: File): {
  ok: true;
  category: PendingBriefAttachment["category"];
  mimeType: string;
} | {
  ok: false;
  error: string;
} {
  const mime = (file.type || "").toLowerCase().trim();
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const inferredMime =
    mime ||
    (ext === "pdf"
      ? "application/pdf"
      : ext === "png"
      ? "image/png"
      : ext === "jpg" || ext === "jpeg"
      ? "image/jpeg"
      : ext === "webp"
      ? "image/webp"
      : ext === "gif"
      ? "image/gif"
      : ext === "mp3"
      ? "audio/mpeg"
      : ext === "wav"
      ? "audio/wav"
      : ext === "m4a"
      ? "audio/mp4"
      : ext === "ogg"
      ? "audio/ogg"
      : ext === "flac"
      ? "audio/flac"
      : "");

  if (!inferredMime || !ALLOWED_REFERENCE_MIME_TYPES.has(inferredMime)) {
    return {
      ok: false,
      error: `${file.name}: supported files are PNG, JPG, WebP, GIF, PDF, MP3, WAV, M4A, OGG, or FLAC.`,
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: `${file.name}: file appears empty.` };
  }
  if (file.size > MAX_REFERENCE_FILE_BYTES) {
    return {
      ok: false,
      error: `${file.name}: exceeds the 8 MB limit per reference file.`,
    };
  }
  const category: PendingBriefAttachment["category"] = inferredMime.startsWith("audio/")
    ? "audio"
    : inferredMime === "application/pdf"
    ? "document"
    : "image";
  return { ok: true, category, mimeType: inferredMime };
}

export const BRIEF_ATTACHMENT_LIMITS = {
  maxFiles: MAX_REFERENCE_FILES,
  maxBytes: MAX_REFERENCE_FILE_BYTES,
};

export function readPendingBriefAttachments(): PendingBriefAttachment[] {
  return [...inMemoryAttachments];
}

export function writePendingBriefAttachments(items: PendingBriefAttachment[]): void {
  inMemoryAttachments = items.slice(0, MAX_REFERENCE_FILES);
}

export function readStudioBriefDraft(): StudioBriefDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(BRIEF_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.idempotencyKey || !parsed.serviceId) return null;
    return parsed as StudioBriefDraft;
  } catch {
    return null;
  }
}

export function saveStudioBriefDraft(draft: StudioBriefDraft): void {
  if (typeof window === "undefined") return;
  try {
    const safePayload: StudioBriefDraft = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    window.sessionStorage.setItem(BRIEF_DRAFT_STORAGE_KEY, JSON.stringify(safePayload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStudioBriefDraft(): void {
  inMemoryAttachments = [];
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(BRIEF_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function hasPendingStudioBriefDraft(): boolean {
  const draft = readStudioBriefDraft();
  if (!draft) return false;
  return Boolean(
    draft.title.trim() ||
      draft.idea.trim() ||
      draft.referenceUrls.length > 0 ||
      inMemoryAttachments.length > 0 ||
      draft.step > 1
  );
}
