export interface LyricsLocalDraftRecord {
  version: 1;
  workspaceId: string;
  releaseId: string;
  rawLyrics: string;
  docStatus: "draft" | "in_review" | "final";
  baseServerHash: string;
  baseServerUpdatedAt: string | null;
  savedAt: number;
}

export type DraftRecoveryEvaluation =
  | { kind: "none" }
  | { kind: "uncontested_recovery"; draft: LyricsLocalDraftRecord }
  | { kind: "conflict"; draft: LyricsLocalDraftRecord };

export interface LyricsDraftStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const DRAFT_KEY_PREFIX = "kh_lyrics_draft_v2";

function sanitizeSegment(value: string | null | undefined, fallback: string): string {
  const clean = String(value || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_");
  return clean || fallback;
}

export function getLyricsDraftStorageKey(
  workspaceId: string,
  releaseId?: string | null
): string {
  const ws = sanitizeSegment(workspaceId, "unknown_ws");
  const rel = sanitizeSegment(releaseId, "standalone");
  return `${DRAFT_KEY_PREFIX}_${ws}_${rel}`;
}

/**
 * Deterministic 32-bit FNV-1a hash used to compare local drafts against server lyrics text
 * without relying on crypto APIs that may vary across headless test environments.
 */
export function computeLyricsTextHash(rawText: string | null | undefined): string {
  const normalized = String(rawText ?? "").replace(/\r\n/g, "\n");
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, "0")}_${normalized.length}`;
}

function getStorage(explicit?: LyricsDraftStorageLike | null): LyricsDraftStorageLike | null {
  if (explicit) return explicit;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function readLyricsDraft(
  workspaceId: string,
  releaseId?: string | null,
  storageOverride?: LyricsDraftStorageLike | null
): LyricsLocalDraftRecord | null {
  if (!workspaceId) return null;
  const storage = getStorage(storageOverride);
  if (!storage) return null;
  const key = getLyricsDraftStorageKey(workspaceId, releaseId);
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LyricsLocalDraftRecord>;
    if (
      parsed.version !== 1 ||
      parsed.workspaceId !== workspaceId ||
      parsed.releaseId !== (releaseId || "standalone") ||
      typeof parsed.rawLyrics !== "string" ||
      typeof parsed.baseServerHash !== "string" ||
      typeof parsed.savedAt !== "number"
    ) {
      return null;
    }
    const status =
      parsed.docStatus === "draft" || parsed.docStatus === "in_review" || parsed.docStatus === "final"
        ? parsed.docStatus
        : "draft";
    return {
      version: 1,
      workspaceId: parsed.workspaceId,
      releaseId: parsed.releaseId,
      rawLyrics: parsed.rawLyrics,
      docStatus: status,
      baseServerHash: parsed.baseServerHash,
      baseServerUpdatedAt:
        typeof parsed.baseServerUpdatedAt === "string" ? parsed.baseServerUpdatedAt : null,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeLyricsDraft(
  record: Omit<LyricsLocalDraftRecord, "version" | "savedAt"> & { savedAt?: number },
  storageOverride?: LyricsDraftStorageLike | null
): boolean {
  if (!record.workspaceId) return false;
  const storage = getStorage(storageOverride);
  if (!storage) return false;
  const normalizedReleaseId = record.releaseId || "standalone";
  const key = getLyricsDraftStorageKey(record.workspaceId, normalizedReleaseId);
  const payload: LyricsLocalDraftRecord = {
    version: 1,
    workspaceId: record.workspaceId,
    releaseId: normalizedReleaseId,
    rawLyrics: record.rawLyrics,
    docStatus: record.docStatus,
    baseServerHash: record.baseServerHash,
    baseServerUpdatedAt: record.baseServerUpdatedAt,
    savedAt: typeof record.savedAt === "number" ? record.savedAt : Date.now(),
  };
  try {
    storage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearLyricsDraft(
  workspaceId: string,
  releaseId?: string | null,
  storageOverride?: LyricsDraftStorageLike | null
): void {
  if (!workspaceId) return;
  const storage = getStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getLyricsDraftStorageKey(workspaceId, releaseId));
  } catch {
    // ignore storage errors
  }
}

export function evaluateDraftRecovery(params: {
  draft: LyricsLocalDraftRecord | null;
  serverLyricsText: string;
  serverUpdatedAt?: string | null;
}): DraftRecoveryEvaluation {
  const { draft, serverLyricsText } = params;
  if (!draft) return { kind: "none" };
  if (!draft.rawLyrics.trim()) return { kind: "none" };

  const currentServerHash = computeLyricsTextHash(serverLyricsText);
  const draftHash = computeLyricsTextHash(draft.rawLyrics);

  // If the local draft matches the server exactly, there is nothing to recover.
  if (draftHash === currentServerHash) {
    return { kind: "none" };
  }

  // If the server version changed since the local draft was forked, report a conflict.
  if (draft.baseServerHash && draft.baseServerHash !== currentServerHash) {
    return { kind: "conflict", draft };
  }

  return { kind: "uncontested_recovery", draft };
}
