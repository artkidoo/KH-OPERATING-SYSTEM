import type { LyricDocumentStatus, LyricTimingStatus } from "./lyricsIntelligence";

export interface ScopedTimedLyricLineSnapshot {
  id: string;
  text: string;
  section?: string;
  timeMs: number | null;
  endMs?: number | null;
  timingStatus?: LyricTimingStatus;
}

export interface LyricsEditableStateSnapshot {
  songTitle: string;
  artistName: string;
  language: string;
  bpm: number;
  explicit: boolean;
  writersText: string;
  rawLyrics: string;
  docStatus: LyricDocumentStatus;
  timedLines: ScopedTimedLyricLineSnapshot[];
}

export interface ScopedLyricsDraftRecord extends LyricsEditableStateSnapshot {
  schemaVersion: 1;
  workspaceId: string;
  releaseId: string;
  baseServerHash: string;
  contentHash: string;
  updatedAt: number;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export type DraftRecoveryEvaluation =
  | {
      mode: "none";
      serverHash: string;
    }
  | {
      mode: "uncontested_recovery" | "conflict";
      serverHash: string;
      localDraft: ScopedLyricsDraftRecord;
      localPreviewLines: string[];
      serverPreviewLines: string[];
    };

export function buildLyricsDraftStorageKey(
  workspaceId: string,
  releaseId?: string | null
): string {
  const cleanWs = String(workspaceId || "").trim() || "no_ws";
  const cleanRel = String(releaseId || "").trim() || "standalone";
  return `kh_lyrics_draft_${cleanWs}_${cleanRel}`;
}

/** Deterministic FNV-1a hash of manuscript text + core lyrics metadata for conflict detection. */
export function buildLyricsContentHash(snapshot: LyricsEditableStateSnapshot): string {
  const normalizedLines = (snapshot.timedLines || []).map((l) => ({
    text: String(l.text || "").trim(),
    section: String(l.section || "").trim(),
    timeMs: typeof l.timeMs === "number" ? Math.round(l.timeMs) : null,
    endMs: typeof l.endMs === "number" ? Math.round(l.endMs) : null,
    timingStatus: l.timingStatus || "untimed",
  }));
  const payload = JSON.stringify({
    songTitle: String(snapshot.songTitle || "").trim(),
    artistName: String(snapshot.artistName || "").trim(),
    language: String(snapshot.language || "").trim(),
    bpm: Number(snapshot.bpm) || 112,
    explicit: Boolean(snapshot.explicit),
    writersText: String(snapshot.writersText || "").trim(),
    rawLyrics: String(snapshot.rawLyrics || "").replace(/\r\n/g, "\n").trim(),
    docStatus: snapshot.docStatus || "draft",
    timedLines: normalizedLines,
  });

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `kh_lyr_${(hash >>> 0).toString(36)}`;
}

function defaultStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadScopedLyricsDraft(
  workspaceId: string,
  releaseId: string | null | undefined,
  storage?: StorageLike | null
): ScopedLyricsDraftRecord | null {
  const store = defaultStorage(storage);
  if (!store || !workspaceId) return null;
  const key = buildLyricsDraftStorageKey(workspaceId, releaseId);
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (String(parsed.workspaceId || "") !== String(workspaceId)) return null;
    const expectedRel = String(releaseId || "").trim() || "standalone";
    if (String(parsed.releaseId || "standalone") !== expectedRel) return null;
    if (typeof parsed.rawLyrics !== "string") return null;
    return parsed as ScopedLyricsDraftRecord;
  } catch {
    return null;
  }
}

export function saveScopedLyricsDraft(
  params: {
    workspaceId: string;
    releaseId: string | null | undefined;
    baseServerHash: string;
    snapshot: LyricsEditableStateSnapshot;
    now?: number;
  },
  storage?: StorageLike | null
): ScopedLyricsDraftRecord | null {
  const store = defaultStorage(storage);
  if (!store || !params.workspaceId) return null;
  const cleanRel = String(params.releaseId || "").trim() || "standalone";
  const contentHash = buildLyricsContentHash(params.snapshot);
  const record: ScopedLyricsDraftRecord = {
    schemaVersion: 1,
    workspaceId: params.workspaceId,
    releaseId: cleanRel,
    baseServerHash: params.baseServerHash,
    contentHash,
    updatedAt: params.now ?? Date.now(),
    ...params.snapshot,
  };
  const key = buildLyricsDraftStorageKey(params.workspaceId, cleanRel);
  try {
    store.setItem(key, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

export function clearScopedLyricsDraft(
  workspaceId: string,
  releaseId: string | null | undefined,
  storage?: StorageLike | null
): void {
  const store = defaultStorage(storage);
  if (!store || !workspaceId) return;
  try {
    store.removeItem(buildLyricsDraftStorageKey(workspaceId, releaseId));
  } catch {
    // ignore storage errors
  }
}

function previewLinesFromText(text: string): string[] {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3);
}

/**
 * Evaluates whether a scoped localStorage draft differs from the authoritative server record.
 * Never returns silent overwrite; callers surface explicit Restore Local Draft vs Keep Server Version choices.
 */
export function evaluateDraftRecovery(
  localDraft: ScopedLyricsDraftRecord | null,
  serverState: LyricsEditableStateSnapshot
): DraftRecoveryEvaluation {
  const serverHash = buildLyricsContentHash(serverState);
  if (!localDraft) {
    return { mode: "none", serverHash };
  }
  const draftHash = localDraft.contentHash || buildLyricsContentHash(localDraft);
  if (draftHash === serverHash) {
    return { mode: "none", serverHash };
  }
  if (!localDraft.rawLyrics.trim() && !serverState.rawLyrics.trim()) {
    return { mode: "none", serverHash };
  }

  const serverHasContent = serverState.rawLyrics.trim().length > 0;
  const serverChangedSinceDraft =
    Boolean(localDraft.baseServerHash) && localDraft.baseServerHash !== serverHash;

  return {
    mode: serverHasContent || serverChangedSinceDraft ? "conflict" : "uncontested_recovery",
    serverHash,
    localDraft,
    localPreviewLines: previewLinesFromText(localDraft.rawLyrics),
    serverPreviewLines: previewLinesFromText(serverState.rawLyrics),
  };
}
