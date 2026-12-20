/**
 * Canonical client-side ownership predicate mirroring server/domain/artistProductCatalog.ts.
 * Release-specific assets, covers, campaign kits, and promo packs belong exclusively
 * to their owning Release Launch Room — never to My Work / Library or general galleries.
 */
export function isReleaseOwnedAsset(asset: any): boolean {
  if (!asset || typeof asset !== "object") return false;
  if (typeof asset.releaseId === "string" && asset.releaseId.trim().length > 0) {
    return true;
  }
  const meta = asset.metadata && typeof asset.metadata === "object" ? asset.metadata : {};
  if (typeof meta.releaseId === "string" && meta.releaseId.trim().length > 0) {
    return true;
  }
  if (asset.category === "cover") return true;
  const source = String(meta.source || "").toLowerCase();
  if (
    source === "release_campaign_kit" ||
    source === "release_promo_pack" ||
    source === "release_upload" ||
    source === "release_cover" ||
    source === "release_audio"
  ) {
    return true;
  }
  if (meta.campaignDeliverableKey || meta.promoPostKey) return true;
  return false;
}
