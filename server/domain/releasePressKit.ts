import { db, type ReleaseRecord } from "../db";
import type { ReleasePressKitConfig } from "../../src/types";
import { resolveCanonicalReleaseLinks } from "../../src/utils/releaseOperations";

export interface PressKitPromoAsset {
  key: string;
  label: string;
  format?: string;
  width?: number;
  height?: number;
  url: string;
}

export interface PublicReleasePressKitPayload {
  releaseId: string;
  slug: string;
  pressKitPath: string;
  releasePagePath: string;
  title: string;
  artistName: string;
  featuredArtists: string[];
  releaseType: string;
  genre: string;
  secondaryGenres: string[];
  releaseDate: string;
  distributionStatus: string;
  headlineNote?: string;
  coverUrl?: string;
  songStory?: string;
  artistBio?: string;
  location?: string;
  artistPublicSlug?: string;
  tracks: Array<{ trackNumber: number; title: string; durationSeconds?: number }>;
  collaboratorCredits: Array<{ id: string; name: string; role: string; handle?: string; platform?: string }>;
  streamingLinks: Record<string, string>;
  destinationVerification: Record<string, { source: "artist_supplied" | "provider_verified"; verificationStatus: "unverified" | "verified" | "mismatch" }>;
  socialLinks: Record<string, string>;
  approvedPromoAssets: PressKitPromoAsset[];
  approvedContact: null | {
    name?: string;
    email?: string;
    role?: string;
  };
  updatedAt: string;
}

function isSafePublicMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^data:image\/svg\+xml/i.test(trimmed)) return false;
  if (trimmed.startsWith("/uploads/covers/") && !trimmed.includes("..")) return true;
  if (/^https:\/\//i.test(trimmed)) return true;
  return false;
}

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed);
}

/**
 * Extracts strictly approved, release-owned campaign promo images without
 * duplicating files into My Work, Studio Vault, or Evergreen Content Engine.
 */
export function collectApprovedReleasePromoAssets(release: ReleaseRecord): PressKitPromoAsset[] {
  const results: PressKitPromoAsset[] = [];
  const seenUrls = new Set<string>();
  const pkg = release.campaignPackage as any;

  if (pkg && typeof pkg === "object") {
    const deliverables = Array.isArray(pkg.deliverables) ? pkg.deliverables : [];
    for (const d of deliverables) {
      if (!d || typeof d !== "object") continue;
      // Only include artist/founder-approved or delivered assets (never internal drafts)
      const status = String(d.status || d.reviewStatus || "").toLowerCase();
      const isApproved =
        status === "approved" ||
        status === "delivered" ||
        status === "posted" ||
        status === "ready";
      if (!isApproved) continue;

      const candidateUrls = [d.renderedUrl, d.publicUrl, d.previewUrl, d.assetUrl].filter(isSafePublicMediaUrl);
      const url = candidateUrls[0];
      if (!url || seenUrls.has(url) || url.toLowerCase().endsWith(".mp4")) continue;
      seenUrls.add(url);
      results.push({
        key: String(d.key || d.id || `asset_${results.length + 1}`),
        label: String(d.title || d.label || d.formatLabel || "Approved Promo Image"),
        format: typeof d.format === "string" ? d.format : undefined,
        width: typeof d.width === "number" ? d.width : undefined,
        height: typeof d.height === "number" ? d.height : undefined,
        url,
      });
    }

    const promoPosts = Array.isArray(pkg.promoPack?.posts) ? pkg.promoPack.posts : [];
    for (const p of promoPosts) {
      if (!p || typeof p !== "object") continue;
      const url = isSafePublicMediaUrl(p.publicUrl)
        ? p.publicUrl
        : isSafePublicMediaUrl(p.renderedUrl)
        ? p.renderedUrl
        : null;
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      results.push({
        key: String(p.key || `promo_${results.length + 1}`),
        label: String(p.title || p.label || "Promo Graphic"),
        width: 1080,
        height: 1080,
        url,
      });
    }
  }

  return results;
}

export function buildPressKitPayload(
  release: ReleaseRecord,
  options?: { requireEnabled?: boolean }
): PublicReleasePressKitPayload | null {
  const cfg: ReleasePressKitConfig = {
    enabled: false,
    showArtistBio: true,
    showSongStory: true,
    showTracklist: true,
    showCredits: true,
    showSocialLinks: true,
    ...(release.pressKitConfig || {}),
  };

  if (options?.requireEnabled !== false && !cfg.enabled) {
    return null;
  }

  const dna = db.getArtistDNA(release.workspaceId);
  const slug = String(release.publicSlug || release.presaveSlug || release.id).trim();
  const primaryGenre = release.primaryGenre || release.genre || dna?.primaryGenre || dna?.genre || "";
  const secondaryGenres = Array.isArray(release.secondaryGenres)
    ? release.secondaryGenres
    : Array.isArray(release.subgenres)
    ? release.subgenres
    : [];

  const canonical = resolveCanonicalReleaseLinks(release);
  const streamingLinks: Record<string, string> = {};
  const addLink = (k: string, raw: unknown) => {
    if (isSafeHttpUrl(raw)) streamingLinks[k] = raw.trim();
  };
  addLink("spotify", release.dspLinks?.spotify || release.smartLinks?.spotify);
  addLink("appleMusic", release.dspLinks?.appleMusic || release.smartLinks?.appleMusic);
  addLink("youtubeMusic", release.smartLinks?.youtubeMusic || release.dspLinks?.youtube || release.smartLinks?.youtube);
  addLink("audiomack", release.dspLinks?.audiomack || release.smartLinks?.audiomack);
  addLink("boomplay", release.dspLinks?.boomplay || release.smartLinks?.boomplay);
  addLink("deezer", release.dspLinks?.deezer);
  addLink("tidal", release.dspLinks?.tidal);
  if (canonical.preSaveLink) streamingLinks.presave = canonical.preSaveLink;

  const destinationVerification: PublicReleasePressKitPayload["destinationVerification"] = {};
  if (release.destinationMetadata && typeof release.destinationMetadata === "object") {
    for (const [k, meta] of Object.entries(release.destinationMetadata)) {
      if (meta && typeof meta === "object") {
        destinationVerification[k] = {
          source: meta.source === "provider_verified" ? "provider_verified" : "artist_supplied",
          verificationStatus:
            meta.verificationStatus === "verified" || meta.verificationStatus === "mismatch"
              ? meta.verificationStatus
              : "unverified",
        };
      }
    }
  }

  const socialLinks: Record<string, string> = {};
  if (cfg.showSocialLinks !== false && dna?.socialLinks && typeof dna.socialLinks === "object") {
    for (const [k, v] of Object.entries(dna.socialLinks)) {
      if (isSafeHttpUrl(v)) socialLinks[k] = v.trim();
    }
  }

  const allApprovedAssets = collectApprovedReleasePromoAssets(release);
  const approvedAllowlist = Array.isArray(cfg.approvedAssetUrls) && cfg.approvedAssetUrls.length > 0
    ? new Set(cfg.approvedAssetUrls.map((u) => u.trim()))
    : null;
  const approvedPromoAssets = approvedAllowlist
    ? allApprovedAssets.filter((a) => approvedAllowlist.has(a.url))
    : allApprovedAssets;

  const tracks = cfg.showTracklist !== false && Array.isArray(release.tracks)
    ? [...release.tracks]
        .sort((a, b) => a.trackNumber - b.trackNumber)
        .map((t) => ({
          trackNumber: t.trackNumber,
          title: t.title,
          ...(t.durationSeconds ? { durationSeconds: t.durationSeconds } : {}),
        }))
    : [];

  const collaboratorCredits = cfg.showCredits !== false && Array.isArray(release.collaboratorCredits)
    ? release.collaboratorCredits.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        ...(c.handle ? { handle: c.handle } : {}),
        ...(c.platform ? { platform: c.platform } : {}),
      }))
    : [];

  const hasApprovedContact = Boolean(
    (cfg.approvedContactName && cfg.approvedContactName.trim()) ||
    (cfg.approvedContactEmail && cfg.approvedContactEmail.trim())
  );

  // Strictly NO master audio URLs, storageKey, splits, or unapproved notes/contacts
  return {
    releaseId: release.id,
    slug,
    pressKitPath: `/r/${encodeURIComponent(slug)}/press-kit`,
    releasePagePath: `/r/${encodeURIComponent(slug)}`,
    title: release.title,
    artistName: release.artistName,
    featuredArtists: Array.isArray(release.featuredArtists) ? release.featuredArtists : [],
    releaseType: release.releaseType,
    genre: primaryGenre,
    secondaryGenres,
    releaseDate: release.releaseDate,
    distributionStatus: release.distributionStatus || "not_submitted",
    headlineNote: cfg.headlineNote?.trim() || undefined,
    coverUrl: isSafePublicMediaUrl(release.coverUrl) ? release.coverUrl : undefined,
    songStory: cfg.showSongStory !== false ? (release.songStory?.trim() || undefined) : undefined,
    artistBio: cfg.showArtistBio !== false ? (dna?.bio?.trim() || undefined) : undefined,
    location: dna?.location?.trim() || undefined,
    artistPublicSlug: dna?.publicEnabled && dna?.publicSlug ? String(dna.publicSlug) : undefined,
    tracks,
    collaboratorCredits,
    streamingLinks,
    destinationVerification,
    socialLinks,
    approvedPromoAssets,
    approvedContact: hasApprovedContact
      ? {
          ...(cfg.approvedContactName?.trim() ? { name: cfg.approvedContactName.trim() } : {}),
          ...(cfg.approvedContactEmail?.trim() ? { email: cfg.approvedContactEmail.trim() } : {}),
          ...(cfg.approvedContactRole?.trim() ? { role: cfg.approvedContactRole.trim() } : {}),
        }
      : null,
    updatedAt: cfg.updatedAt || release.updatedAt || new Date().toISOString(),
  };
}

export function getPublicReleasePressKitBySlug(slug: string): PublicReleasePressKitPayload | null {
  const normSlug = String(slug || "").trim().toLowerCase();
  if (!normSlug) return null;
  const rel = db
    .getAllWorkspaces()
    .filter((ws) => ws.identityType === "artist" && ws.status !== "suspended")
    .flatMap((ws) => db.getReleases(ws.id, { includeArchived: false }))
    .find(
      (r) =>
        (r.publicSlug || "").toLowerCase() === normSlug &&
        r.publicEnabled === true &&
        r.archived !== true &&
        r.status !== "draft" &&
        r.status !== "cancelled" &&
        r.status !== "archived"
    );
  if (!rel) return null;
  return buildPressKitPayload(rel, { requireEnabled: true });
}

export function getWorkspaceReleasePressKit(workspaceId: string, releaseId: string) {
  const rel = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
  if (!rel) return null;
  const config: ReleasePressKitConfig = {
    enabled: false,
    showArtistBio: true,
    showSongStory: true,
    showTracklist: true,
    showCredits: true,
    showSocialLinks: true,
    ...(rel.pressKitConfig || {}),
  };
  return {
    config,
    publicReleaseEnabled: Boolean(rel.publicEnabled && rel.publicSlug),
    publicSlug: rel.publicSlug || null,
    availablePromoAssets: collectApprovedReleasePromoAssets(rel),
    preview: buildPressKitPayload(rel, { requireEnabled: false }),
  };
}
