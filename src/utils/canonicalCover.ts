import type { Asset, ProductionJob, Release } from "../types";

export interface CanonicalCoverResolution {
  canonicalUrl: string;
  canonicalAssetId?: string;
  sourceLabel: string;
  revisionProofs: Array<{
    id: string;
    title: string;
    versionNumber: number;
    previewUrl: string;
    status: string;
  }>;
}

const PROMO_TAGS_OR_KEYS = new Set([
  "social_promo",
  "promo_pack",
  "release-announcement",
  "announcement",
  "teaser",
  "countdown",
  "banner",
  "poster",
  "motion-canvas",
  "release-motion-package",
]);

function normalizeAssetUrl(raw?: string): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.split("#")[0];
}

export function isPromoOnlyAsset(asset: any): boolean {
  if (!asset) return false;
  const key = String(asset?.metadata?.releaseAssetKey || asset?.releaseAssetKey || "").toLowerCase();
  if (key && key !== "cover-artwork" && key !== "cover_artwork" && PROMO_TAGS_OR_KEYS.has(key)) {
    return true;
  }
  const cat = String(asset?.category || asset?.assetKind || "").toLowerCase();
  if (cat && !["cover", "artwork"].includes(cat)) {
    return true;
  }
  const tags: string[] = Array.isArray(asset?.tags)
    ? asset.tags.map((t: unknown) => String(t).toLowerCase())
    : [];
  return tags.some((t) => PROMO_TAGS_OR_KEYS.has(t));
}

export function isSupersededOrArchivedAsset(asset: any): boolean {
  if (!asset) return true;
  if (asset.archived === true || asset.status === "archived" || asset.status === "superseded") {
    return true;
  }
  if (Boolean(asset.supersededByAssetId)) {
    return true;
  }
  return false;
}

/**
 * Resolves ONE canonical cover URL + clean non-duplicate revision proof history
 * for a given release, ensuring replaced/superseded covers and promo graphics
 * never appear as duplicate cover images.
 */
export function resolveCanonicalReleaseCover(params: {
  release?: Release | null;
  planCoverUrl?: string;
  coverJob?: ProductionJob | null;
  assets?: Asset[];
}): CanonicalCoverResolution {
  const { release, planCoverUrl, coverJob, assets = [] } = params;
  if (!release) {
    return { canonicalUrl: "", sourceLabel: "", revisionProofs: [] };
  }

  const activeCoverAssets = assets
    .filter((a: any) => {
      if (isSupersededOrArchivedAsset(a)) return false;
      if (a.releaseId && a.releaseId !== release.id) return false;
      const isCoverCat =
        a.id === release.coverAssetId ||
        a.category === "cover" ||
        a.assetKind === "cover" ||
        a.metadata?.releaseAssetKey === "cover-artwork";
      if (!isCoverCat) return false;
      if (isPromoOnlyAsset(a) && a.id !== release.coverAssetId) return false;
      return Boolean(a.url);
    })
    .sort((a: any, b: any) => {
      if (a.id === release.coverAssetId) return -1;
      if (b.id === release.coverAssetId) return 1;
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });

  const matchedAsset =
    (release.coverAssetId
      ? activeCoverAssets.find((a) => a.id === release.coverAssetId)
      : undefined) || activeCoverAssets[0];

  const approvedJobVersions = (coverJob?.deliverables || [])
    .flatMap((d: any) =>
      (Array.isArray(d.versions) ? d.versions : []).map((v: any) => ({
        id: String(v.id || `${d.id}_v${v.versionNumber}`),
        title: String(v.title || d.title || release.title),
        versionNumber: Number(v.versionNumber || 1),
        previewUrl: String(v.previewUrl || v.fileUrl || ""),
        fileUrl: String(v.fileUrl || v.previewUrl || ""),
        status: String(v.status || ""),
        internalOnly: Boolean(v.internalOnly),
        artifactOrigin: String(v.artifactOrigin || ""),
      }))
    )
    .filter(
      (v) =>
        !v.internalOnly &&
        v.status !== "internal" &&
        v.status !== "internal_review" &&
        v.artifactOrigin !== "ai_generated_draft" &&
        Boolean(v.previewUrl || v.fileUrl)
    );

  const approvedOrDeliveredVer = [...approvedJobVersions]
    .reverse()
    .find((v) => v.status === "approved" || v.status === "delivered");

  const canonicalUrl =
    matchedAsset?.url ||
    release.coverUrl ||
    planCoverUrl ||
    approvedOrDeliveredVer?.fileUrl ||
    approvedOrDeliveredVer?.previewUrl ||
    "";

  const canonicalNormalized = normalizeAssetUrl(canonicalUrl);

  const seenProofUrls = new Set<string>();
  if (canonicalNormalized) {
    seenProofUrls.add(canonicalNormalized);
  }

  const revisionProofs: CanonicalCoverResolution["revisionProofs"] = [];
  for (const v of approvedJobVersions) {
    const imgUrl = v.previewUrl || v.fileUrl;
    const norm = normalizeAssetUrl(imgUrl);
    if (!norm || seenProofUrls.has(norm)) continue;
    seenProofUrls.add(norm);
    revisionProofs.push({
      id: v.id,
      title: v.title,
      versionNumber: v.versionNumber,
      previewUrl: imgUrl,
      status: v.status,
    });
  }

  const sourceLabel = matchedAsset
    ? "Master Cover File"
    : approvedOrDeliveredVer
    ? "Approved Studio Cover"
    : canonicalUrl
    ? "Release Cover"
    : "";

  return {
    canonicalUrl,
    canonicalAssetId: matchedAsset?.id || release.coverAssetId,
    sourceLabel,
    revisionProofs,
  };
}

/**
 * Deduplicates promotion/deliverable vault entries by canonical asset/URL
 * so superseded cover assets or duplicate library/job pointers never repeat.
 */
export function dedupePromotionDeliverables<
  T extends {
    id: string;
    sourceType?: string;
    releaseId?: string;
    previewUrl?: string;
    downloadUrl?: string;
    category?: string;
    title?: string;
  }
>(items: T[]): T[] {
  const rank = (item: T) => {
    switch (item.sourceType) {
      case "production_deliverable":
        return 5;
      case "campaign_kit_deliverable":
        return 4;
      case "promotional_item":
        return 3;
      case "production_request":
        return 2;
      case "library_asset":
      default:
        return 1;
    }
  };

  const sorted = [...items].sort((a, b) => rank(b) - rank(a));
  const seenKeys = new Set<string>();
  const kept: T[] = [];

  for (const item of sorted) {
    const urlNorm = normalizeAssetUrl(item.previewUrl || item.downloadUrl);
    if (urlNorm) {
      const urlKey = `${item.releaseId || "ws"}::${urlNorm}`;
      if (seenKeys.has(urlKey)) continue;
      seenKeys.add(urlKey);
    } else if (item.id) {
      if (seenKeys.has(item.id)) continue;
      seenKeys.add(item.id);
    }
    kept.push(item);
  }

  return kept;
}
