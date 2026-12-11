import type {
  CultureFranchiseId,
  CultureInteractiveToolId,
  IdentityType,
  PendingPublicHandoff,
} from "../types";

const PENDING_HANDOFF_KEY = "keedohub_pending_handoff_v1";
const LOCAL_CULTURE_PREFS_KEY = "keedohub_local_culture_prefs";

export function readPendingPublicHandoff(): PendingPublicHandoff | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_HANDOFF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || parsed.appliedAt) return null;
    return parsed as PendingPublicHandoff;
  } catch {
    return null;
  }
}

export function savePendingPublicHandoff(patch: Partial<PendingPublicHandoff> & { source: string }): PendingPublicHandoff | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = readPendingPublicHandoff();
    let localCulture: {
      savedArticleSlugs?: string[];
      savedDropIds?: string[];
      followedFranchises?: CultureFranchiseId[];
    } = {};
    try {
      const localRaw = window.localStorage.getItem(LOCAL_CULTURE_PREFS_KEY);
      if (localRaw) localCulture = JSON.parse(localRaw) || {};
    } catch {
      localCulture = {};
    }

    const next: PendingPublicHandoff = {
      ...(existing || {}),
      ...patch,
      source: patch.source || existing?.source || "kh_culture",
      savedArticleSlugs: Array.from(
        new Set([
          ...(existing?.savedArticleSlugs || []),
          ...(localCulture.savedArticleSlugs || []),
          ...(patch.savedArticleSlugs || []),
        ])
      ),
      savedDropIds: Array.from(
        new Set([
          ...(existing?.savedDropIds || []),
          ...(localCulture.savedDropIds || []),
          ...(patch.savedDropIds || []),
        ])
      ),
      followedFranchises: Array.from(
        new Set([
          ...(existing?.followedFranchises || []),
          ...(localCulture.followedFranchises || []),
          ...(patch.followedFranchises || []),
        ])
      ) as CultureFranchiseId[],
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    window.localStorage.setItem(PENDING_HANDOFF_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}

export function capturePendingToolHandoff(params: {
  toolId: CultureInteractiveToolId;
  toolTitle: string;
  toolInput: Record<string, string>;
  track: IdentityType;
  cultureSlug?: string;
}): PendingPublicHandoff | null {
  return savePendingPublicHandoff({
    source: "interactive_tools_lab",
    track: params.track,
    toolId: params.toolId,
    toolTitle: params.toolTitle,
    toolInput: { ...params.toolInput },
    cultureSlug: params.cultureSlug,
  });
}

export function collectLocalCulturePreferencesForHandoff(): PendingPublicHandoff | null {
  if (typeof window === "undefined") return null;
  const existing = readPendingPublicHandoff();
  if (existing) return existing;
  try {
    const raw = window.localStorage.getItem(LOCAL_CULTURE_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const hasItems =
      (Array.isArray(parsed?.savedArticleSlugs) && parsed.savedArticleSlugs.length > 0) ||
      (Array.isArray(parsed?.savedDropIds) && parsed.savedDropIds.length > 0) ||
      (Array.isArray(parsed?.followedFranchises) && parsed.followedFranchises.length > 0);
    if (!hasItems) return null;
    return {
      source: "kh_culture_bookmarks",
      savedArticleSlugs: parsed.savedArticleSlugs || [],
      savedDropIds: parsed.savedDropIds || [],
      followedFranchises: parsed.followedFranchises || [],
      createdAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearPendingPublicHandoff(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_HANDOFF_KEY);
  } catch {
    // ignore storage errors
  }
}
