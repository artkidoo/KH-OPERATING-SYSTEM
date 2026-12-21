import { inspectAudioBuffer, inspectStoredPrivateAudioFile, type AudioFileInspectionResult } from "../audio/audioInspector";
import { inspectStoredCoverFile, type ColorProfileClassification, type CoverImageInspectionResult } from "../audio/imageInspector";
import { db, type AssetRecord, type ReleaseRecord, type ReleaseTrackRecord } from "../db";
import {
  listDistributorRequirementProfiles,
  resolveDistributorRequirementProfile,
  type DistributorRequirementProfile,
} from "./distributorRequirements";
import {
  computeDistributionLifecycleStage,
  type DistributionReadinessStage,
} from "../../src/utils/releaseOperations";

export type ReadinessCheckStatus = "ready" | "needs_attention" | "requires_confirmation" | "not_assessed";

export type ReadinessCheckCategory =
  | "artwork"
  | "audio"
  | "metadata"
  | "identifiers"
  | "rights_master"
  | "rights_publishing"
  | "destinations";

export type IdentifierOriginStatus =
  | "missing"
  | "invalid"
  | "artist_supplied"
  | "distributor_assigned"
  | "verified";

export interface ReadinessFixLocation {
  screenLabel: string;
  sectionTarget: string;
  releaseTab?: "overview" | "timeline" | "creative" | "content" | "links" | "results" | "readiness";
  actionHint: string;
}

export interface ReadinessCheckItem {
  id: string;
  category: ReadinessCheckCategory;
  title: string;
  status: ReadinessCheckStatus;
  critical: boolean;
  summary: string;
  whyItMatters: string;
  whatNeedsCorrection?: string;
  whereToFix: ReadinessFixLocation;
  distributorDependency: "universal" | "distributor_specific";
  distributorNote?: string;
}

export interface TrackAudioInspectionSummary {
  trackId: string;
  trackNumber: number;
  title: string;
  fileName: string;
  formatDetected: string;
  lossless: boolean;
  sampleRateHz?: number;
  bitDepth?: number;
  channels?: number;
  durationSeconds?: number;
  sizeBytes: number;
  readable: boolean;
  fileExists: boolean;
  sha256Matches?: boolean;
  isrc: string;
  isrcStatus: IdentifierOriginStatus;
  isrcValid: boolean;
  warnings: string[];
  errors: string[];
}

export interface OwnershipCategorySummary {
  documented: boolean;
  totalPercentage: number | null;
  balanced100: boolean;
  collaboratorCount: number;
  disputed: boolean;
  executed: boolean;
  legalVerifiedByKeedoHub: false;
  collaboratorsRedacted?: boolean;
  collaborators?: Array<{
    name: string;
    role: string;
    percentage: number;
    ipiNumber?: string;
    proAffiliation?: string;
  }>;
  status: ReadinessCheckStatus;
  disclosure: string;
}

export interface ReleaseDistributionReadinessReport {
  releaseId: string;
  workspaceId: string;
  releaseTitle: string;
  releaseType: string;
  generatedAt: string;
  overallStatus: ReadinessCheckStatus;
  readinessStage: DistributionReadinessStage;
  blockingReasons: string[];
  profile: DistributorRequirementProfile;
  availableProfiles: Array<{ id: string; name: string; category: string }>;
  counts: {
    ready: number;
    needs_attention: number;
    requires_confirmation: number;
    not_assessed: number;
    total: number;
  };
  externalDistributionActive: false;
  liveSubmissionClaimed: false;
  connectedAccountsRequired: false;
  artwork: {
    present: boolean;
    source: "uploaded" | "commissioned" | "external_url" | "missing";
    format?: string;
    width?: number;
    height?: number;
    aspectRatio?: number;
    colorSpace?: string;
    colorProfileStatus: ColorProfileClassification | "not_inspected";
    iccProfileName?: string;
    sha256Matches?: boolean;
    warnings: string[];
    errors: string[];
  };
  audio: {
    trackCount: number;
    expectedRangeLabel: string;
    allLossless: boolean;
    allReadable: boolean;
    tracks: TrackAudioInspectionSummary[];
  };
  identifiers: {
    upc: {
      value: string;
      status: IdentifierOriginStatus;
      validFormat: boolean;
      formatKind?: "UPC-A" | "EAN-13";
    };
    isrcSummary: {
      tracksWithValidIsrc: number;
      totalTracks: number;
      missingCount: number;
      invalidCount: number;
    };
  };
  metadata: {
    title: string;
    artistName: string;
    featuredArtists: string[];
    genre: string;
    releaseType: string;
    releaseDate: string;
    explicitContent: "clean" | "explicit" | "unknown";
    primaryLanguage: string;
  };
  ownership: {
    master: OwnershipCategorySummary;
    publishing: OwnershipCategorySummary;
    separationNotice: string;
  };
  checks: ReadinessCheckItem[];
  honestDisclosures: string[];
}

export function validateUpcOrEanCode(raw?: string): {
  present: boolean;
  valid: boolean;
  normalized: string;
  formatKind?: "UPC-A" | "EAN-13";
  error?: string;
} {
  const normalized = String(raw || "").replace(/[\s-]+/g, "").trim();
  if (!normalized) {
    return { present: false, valid: false, normalized: "" };
  }
  if (!/^\d+$/.test(normalized)) {
    return {
      present: true,
      valid: false,
      normalized,
      error: "UPC/EAN must contain numeric digits only.",
    };
  }
  if (normalized.length !== 12 && normalized.length !== 13) {
    return {
      present: true,
      valid: false,
      normalized,
      error: `UPC/EAN has ${normalized.length} digits; valid GTIN barcodes must be 12 digits (UPC-A) or 13 digits (EAN-13).`,
    };
  }

  // GS1 mod-10 check digit validation
  const digits = normalized.split("").map((d) => Number(d));
  const checkDigit = digits[digits.length - 1];
  const body = digits.slice(0, digits.length - 1);
  let sum = 0;
  // Weight 3 starts from rightmost body digit alternating 3, 1, 3, 1...
  for (let i = body.length - 1, posFromRight = 1; i >= 0; i--, posFromRight++) {
    sum += body[i] * (posFromRight % 2 === 1 ? 3 : 1);
  }
  const expectedCheck = (10 - (sum % 10)) % 10;
  if (expectedCheck !== checkDigit) {
    return {
      present: true,
      valid: false,
      normalized,
      formatKind: normalized.length === 12 ? "UPC-A" : "EAN-13",
      error: `UPC/EAN check digit failed GS1 validation (expected trailing digit ${expectedCheck}, found ${checkDigit}).`,
    };
  }

  return {
    present: true,
    valid: true,
    normalized,
    formatKind: normalized.length === 12 ? "UPC-A" : "EAN-13",
  };
}

export function validateIsrcCode(raw?: string): {
  present: boolean;
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = String(raw || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "")
    .trim();
  if (!normalized) {
    return { present: false, valid: false, normalized: "" };
  }
  if (!/^[A-Z]{2}[A-Z0-9]{3}\d{2}\d{5}$/.test(normalized)) {
    return {
      present: true,
      valid: false,
      normalized,
      error:
        "ISRC must follow ISO 3901 12-character format (CC-XXX-YY-NNNNN, e.g. NGKH12600142).",
    };
  }
  return {
    present: true,
    valid: true,
    normalized,
  };
}

function resolveIdentifierOrigin(params: {
  present: boolean;
  valid: boolean;
  source?: string;
  confirmed?: boolean;
}): IdentifierOriginStatus {
  if (!params.present) return "missing";
  if (!params.valid) return "invalid";
  if (params.confirmed || params.source === "verified") return "verified";
  if (params.source === "distributor_assigned") return "distributor_assigned";
  return "artist_supplied";
}

function parseExplicitContent(release: ReleaseRecord): "clean" | "explicit" | "unknown" {
  const raw = (release as any).explicitContent ?? (release as any).explicitAdvisory;
  if (raw === true || raw === "explicit") return "explicit";
  if (raw === false || raw === "clean") return "clean";
  return "unknown";
}

function parsePrimaryLanguage(release: ReleaseRecord): string {
  const raw =
    (release as any).primaryLanguage ||
    (release as any).language ||
    (release.lyrics && typeof release.lyrics === "object" ? (release.lyrics as any).language : "");
  return String(raw || "").trim();
}

function getExpectedTrackRange(releaseType: string): {
  min: number;
  max: number | null;
  label: string;
} {
  const norm = String(releaseType || "single").trim().toLowerCase();
  if (norm === "single") {
    return { min: 1, max: 3, label: "1–3 tracks (Single)" };
  }
  if (norm === "ep") {
    return { min: 2, max: 6, label: "2–6 tracks (EP)" };
  }
  if (norm === "album") {
    return { min: 7, max: null, label: "7+ tracks (Album)" };
  }
  return { min: 1, max: null, label: "1+ tracks" };
}

export function inspectReleaseDistributionReadiness(params: {
  release: ReleaseRecord;
  assets: AssetRecord[];
  profileId?: string;
  includeCollaboratorDetails?: boolean;
}): ReleaseDistributionReadinessReport {
  const { release, assets } = params;
  const includeCollab = params.includeCollaboratorDetails !== false;
  const profile = resolveDistributorRequirementProfile(params.profileId);
  const checks: ReadinessCheckItem[] = [];

  // ---------------------------------------------------------------------------
  // 1. ARTWORK INSPECTION (Read-Only from Cover Vault or Asset Record)
  // ---------------------------------------------------------------------------
  const coverAsset = release.coverAssetId
    ? db.getInternalAssetById(release.coverAssetId, release.workspaceId) ||
      assets.find((a) => a.id === release.coverAssetId && a.workspaceId === release.workspaceId)
    : undefined;

  const storedInspection: (CoverImageInspectionResult & { fileExists: boolean; sha256Matches?: boolean }) | null =
    coverAsset?.storageKey
      ? inspectStoredCoverFile(coverAsset.storageKey, coverAsset.sha256)
      : release.coverUrl && release.coverUrl.startsWith("/uploads/covers/")
      ? inspectStoredCoverFile(release.coverUrl, coverAsset?.sha256)
      : null;

  const coverPresent = Boolean(release.coverAssetId || release.coverUrl || coverAsset);
  const coverSource: ReleaseDistributionReadinessReport["artwork"]["source"] = !coverPresent
    ? "missing"
    : storedInspection
    ? "uploaded"
    : release.coverMetadata?.source === "commissioned"
    ? "commissioned"
    : "external_url";

  const artworkFormat = storedInspection?.format || release.coverMetadata?.format;
  const artworkWidth = storedInspection?.width ?? release.coverMetadata?.width;
  const artworkHeight = storedInspection?.height ?? release.coverMetadata?.height;
  const artworkAspect =
    storedInspection?.aspectRatio ??
    (artworkWidth && artworkHeight ? Number((artworkWidth / artworkHeight).toFixed(3)) : undefined);
  const colorSpace = storedInspection?.colorSpace;
  const colorProfileStatus: ColorProfileClassification | "not_inspected" =
    storedInspection?.colorProfileStatus || "not_inspected";

  const artworkWarnings = [...(storedInspection?.warnings || [])];
  const artworkErrors = [...(storedInspection?.technicalErrors || [])];

  if (!coverPresent) {
    checks.push({
      id: "artwork_presence",
      category: "artwork",
      title: "Cover Artwork Uploaded",
      status: "needs_attention",
      critical: true,
      summary: "No cover artwork attached to this release.",
      whyItMatters:
        "All streaming distributors require a release cover image (and KeedoHub's Release Plan uses Milestone 1 artwork).",
      whatNeedsCorrection:
        "Upload a 3000×3000px sRGB JPEG or PNG cover image, or request and approve a cover in Creative & Artwork.",
      whereToFix: {
        screenLabel: "Releases · Creative & Artwork",
        sectionTarget: "creative",
        releaseTab: "creative",
        actionHint: "Upload cover image or request/approve artwork directly in Creative & Artwork.",
      },
      distributorDependency: "universal",
    });
  } else if (storedInspection && !storedInspection.fileExists) {
    checks.push({
      id: "artwork_integrity",
      category: "artwork",
      title: "Cover Artwork File Integrity",
      status: "needs_attention",
      critical: true,
      summary: "Cover artwork reference exists, but the underlying image file could not be read from cover storage.",
      whyItMatters: "Corrupted or missing master artwork prevents distributor ingestion.",
      whatNeedsCorrection: "Re-upload the high-resolution cover file to restore verified binary integrity.",
      whereToFix: {
        screenLabel: "Releases · Upload Cover Artwork",
        sectionTarget: "releases",
        releaseTab: "creative",
        actionHint: "Re-upload a valid 3000×3000px JPEG or PNG cover image.",
      },
      distributorDependency: "universal",
    });
  } else if (artworkErrors.length > 0 || (storedInspection && !storedInspection.ok)) {
    checks.push({
      id: "artwork_integrity",
      category: "artwork",
      title: "Cover Artwork File Integrity",
      status: "needs_attention",
      critical: true,
      summary: artworkErrors[0] || "Cover image failed technical header inspection.",
      whyItMatters: "Corrupted headers, checksum mismatches, or disguised markup files are rejected on ingestion.",
      whatNeedsCorrection: "Export a clean flattened JPEG or PNG cover and re-upload.",
      whereToFix: {
        screenLabel: "Releases · Upload Cover Artwork",
        sectionTarget: "releases",
        releaseTab: "creative",
        actionHint: "Replace the artwork file with a valid PNG or JPEG master.",
      },
      distributorDependency: "universal",
    });
  } else {
    // Format check against distributor profile
    const fmtUpper = String(artworkFormat || "").toUpperCase();
    if (!fmtUpper) {
      checks.push({
        id: "artwork_format",
        category: "artwork",
        title: "Cover Artwork Format",
        status: "not_assessed",
        critical: false,
        summary: "Cover format could not be determined from stored binary headers.",
        whyItMatters: `Most distributors accept ${profile.artwork.allowedFormats.join(" or ")} only.`,
        whereToFix: {
          screenLabel: "Releases · Upload Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "Upload original PNG or JPEG file directly so KeedoHub can inspect raw headers.",
        },
        distributorDependency: "distributor_specific",
        distributorNote: `Profile '${profile.name}' accepts ${profile.artwork.allowedFormats.join(" / ")}.`,
      });
    } else if (!profile.artwork.allowedFormats.includes(fmtUpper as any)) {
      checks.push({
        id: "artwork_format",
        category: "artwork",
        title: "Cover Artwork Format",
        status: "needs_attention",
        critical: true,
        summary: `Artwork is ${fmtUpper}, which is unsuitable for most DSP distributors (Web preview only).`,
        whyItMatters: `Accredited distributors under '${profile.name}' require ${profile.artwork.allowedFormats.join(" or ")}.`,
        whatNeedsCorrection: `Convert or export artwork as ${profile.artwork.allowedFormats.join(" or ")} without upscaling from a compressed copy.`,
        whereToFix: {
          screenLabel: "Releases · Upload Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "Upload a 3000×3000px JPEG or PNG export.",
        },
        distributorDependency: "distributor_specific",
        distributorNote: `Requires ${profile.artwork.allowedFormats.join(" or ")}.`,
      });
    } else {
      checks.push({
        id: "artwork_format",
        category: "artwork",
        title: "Cover Artwork Format",
        status: "ready",
        critical: true,
        summary: `Verified ${fmtUpper} image signature${storedInspection?.sha256Matches ? " with matching SHA-256 checksum" : ""}.`,
        whyItMatters: "Valid image headers and checksum integrity avoid store ingestion rejections.",
        whereToFix: {
          screenLabel: "Releases · Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "No action needed.",
        },
        distributorDependency: "universal",
      });
    }

    // Dimensions & Square aspect ratio check
    if (!artworkWidth || !artworkHeight) {
      checks.push({
        id: "artwork_dimensions",
        category: "artwork",
        title: "Artwork Dimensions & Aspect Ratio",
        status: "not_assessed",
        critical: true,
        summary: "Pixel dimensions could not be verified from stored file bytes.",
        whyItMatters: `DSPs require ${profile.artwork.minWidthPx}×${profile.artwork.minHeightPx}px 1:1 square artwork.`,
        whatNeedsCorrection: "Upload the raw cover artwork file so actual dimensions can be verified.",
        whereToFix: {
          screenLabel: "Releases · Upload Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "Upload your 3000×3000px master artwork.",
        },
        distributorDependency: "universal",
      });
    } else {
      const isSquare = Math.abs(artworkWidth / artworkHeight - 1) <= 0.02;
      const meetsMin =
        artworkWidth >= profile.artwork.minWidthPx &&
        artworkHeight >= profile.artwork.minHeightPx;
      if (!isSquare || !meetsMin) {
        checks.push({
          id: "artwork_dimensions",
          category: "artwork",
          title: "Artwork Dimensions & Aspect Ratio",
          status: "needs_attention",
          critical: true,
          summary: `Detected ${artworkWidth}×${artworkHeight}px (${isSquare ? "square" : "non-square"}); ${profile.artwork.minWidthPx}×${profile.artwork.minHeightPx}px 1:1 square required.`,
          whyItMatters: "Low-resolution or rectangular artwork is automatically rejected by Spotify, Apple Music, and aggregators.",
          whatNeedsCorrection: `Provide an uncompressed ${profile.artwork.recommendedSizePx}×${profile.artwork.recommendedSizePx}px 1:1 square master.`,
          whereToFix: {
            screenLabel: "Artwork Studio / Release Cover Upload",
            sectionTarget: "artwork",
            releaseTab: "creative",
            actionHint: "Export or upload a 3000×3000px square cover.",
          },
          distributorDependency: "distributor_specific",
          distributorNote: `Target profile requires minimum ${profile.artwork.minWidthPx}×${profile.artwork.minHeightPx}px square.`,
        });
      } else {
        checks.push({
          id: "artwork_dimensions",
          category: "artwork",
          title: "Artwork Dimensions & Aspect Ratio",
          status: "ready",
          critical: true,
          summary: `${artworkWidth}×${artworkHeight}px (1:1 square) meets ${profile.artwork.minWidthPx}×${profile.artwork.minHeightPx}px requirement.`,
          whyItMatters: "High-resolution 1:1 square geometry preserves crisp presentation across all store players.",
          whereToFix: {
            screenLabel: "Releases · Cover Artwork",
            sectionTarget: "releases",
            releaseTab: "creative",
            actionHint: "No action needed.",
          },
          distributorDependency: "universal",
        });
      }
    }

    // Color Profile / sRGB Check
    if (colorProfileStatus === "srgb") {
      checks.push({
        id: "artwork_color_profile",
        category: "artwork",
        title: "Artwork Color Space (sRGB)",
        status: "ready",
        critical: false,
        summary: `Verified sRGB color profile (${storedInspection?.iccProfileName || "sRGB"}).`,
        whyItMatters: "DSPs render cover artwork in sRGB RGB; print CMYK or wide-gamut profiles shift colors or trigger rejections.",
        whereToFix: {
          screenLabel: "Releases · Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "No action needed.",
        },
        distributorDependency: "universal",
      });
    } else if (
      colorProfileStatus === "cmyk" ||
      colorProfileStatus === "grayscale" ||
      colorProfileStatus === "non_srgb_icc"
    ) {
      checks.push({
        id: "artwork_color_profile",
        category: "artwork",
        title: "Artwork Color Space (sRGB)",
        status: "needs_attention",
        critical: true,
        summary:
          colorProfileStatus === "cmyk"
            ? "Detected CMYK print color mode instead of RGB/sRGB."
            : colorProfileStatus === "grayscale"
            ? "Detected grayscale color encoding instead of RGB/sRGB."
            : `Detected non-sRGB ICC profile (${storedInspection?.iccProfileName || "wide gamut"}).`,
        whyItMatters: "Print CMYK and some non-sRGB profiles are rejected by DSP ingestion pipelines.",
        whatNeedsCorrection: "Convert the artwork to RGB and embed the sRGB IEC61966-2.1 color profile before re-uploading.",
        whereToFix: {
          screenLabel: "Releases · Upload Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "Export with sRGB RGB profile in your design editor and re-upload.",
        },
        distributorDependency: "universal",
      });
    } else if (colorProfileStatus === "rgb_untagged") {
      checks.push({
        id: "artwork_color_profile",
        category: "artwork",
        title: "Artwork Color Space (sRGB)",
        status: "requires_confirmation",
        critical: false,
        summary: "Image uses 3-channel RGB without an explicit embedded sRGB ICC/chunk marker.",
        whyItMatters:
          "Most web-saved RGB images are implicitly sRGB, but strict aggregators prefer an explicitly tagged sRGB profile.",
        whatNeedsCorrection:
          "Confirm your export was created in sRGB (or re-export with 'Embed sRGB Color Profile' enabled).",
        whereToFix: {
          screenLabel: "Releases · Upload Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "Optional: re-export with embedded sRGB IEC61966-2.1 ICC profile.",
        },
        distributorDependency: "distributor_specific",
        distributorNote: "Some aggregators accept untagged RGB; strict pipelines prefer embedded sRGB.",
      });
    } else {
      checks.push({
        id: "artwork_color_profile",
        category: "artwork",
        title: "Artwork Color Space (sRGB)",
        status: "not_assessed",
        critical: false,
        summary: "Raw cover file bytes are not stored in KeedoHub's local cover vault to inspect ICC/sRGB headers.",
        whyItMatters: "External or unstored URLs cannot be verified server-side for CMYK vs sRGB.",
        whatNeedsCorrection: "Upload the final 3000×3000px master file directly or confirm sRGB in your design tool.",
        whereToFix: {
          screenLabel: "Releases · Upload Cover Artwork",
          sectionTarget: "releases",
          releaseTab: "creative",
          actionHint: "Upload your final cover file to enable header verification.",
        },
        distributorDependency: "universal",
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. MASTER AUDIO & TRACK SEQUENCE INSPECTION (Read-Only)
  // ---------------------------------------------------------------------------
  const sortedTracks: ReleaseTrackRecord[] = Array.isArray(release.tracks)
    ? [...release.tracks].sort((a, b) => (a.trackNumber || 0) - (b.trackNumber || 0))
    : [];

  // Fallback synthetic view if release uses legacy single masterAudioAssetId without tracks[]
  const effectiveTrackSources: Array<{
    trackId: string;
    trackNumber: number;
    title: string;
    assetId?: string;
    fileName: string;
    sizeBytes: number;
    sha256?: string;
    isrc?: string;
    durationSeconds?: number;
  }> =
    sortedTracks.length > 0
      ? sortedTracks.map((t) => ({
          trackId: t.id,
          trackNumber: t.trackNumber,
          title: t.title,
          assetId: t.assetId,
          fileName: t.fileName,
          sizeBytes: t.sizeBytes,
          sha256: t.sha256,
          isrc: t.isrc || (sortedTracks.length === 1 ? release.isrc : undefined),
          durationSeconds: t.durationSeconds,
        }))
      : release.masterAudioAssetId || release.audioAssetId
      ? [
          {
            trackId: "primary_audio",
            trackNumber: 1,
            title: release.title || "Track 1",
            assetId: release.masterAudioAssetId || release.audioAssetId,
            fileName: release.masterAudioName || "master_audio",
            sizeBytes: release.masterAudioSizeBytes || 0,
            sha256: release.masterAudioSha256,
            isrc: release.isrc,
          },
        ]
      : [];

  const trackSummaries: TrackAudioInspectionSummary[] = effectiveTrackSources.map((src) => {
    const internalAsset = src.assetId
      ? db.getInternalAssetById(src.assetId, release.workspaceId)
      : undefined;
    const asset =
      internalAsset ||
      (src.assetId
        ? assets.find((a) => a.id === src.assetId && a.workspaceId === release.workspaceId)
        : undefined);
    const storageKey = internalAsset?.storageKey || (asset as any)?.storageKey;

    let inspected: AudioFileInspectionResult;
    if (storageKey) {
      inspected = inspectStoredPrivateAudioFile(storageKey, src.sha256 || asset?.sha256);
    } else if (src.assetId && asset) {
      inspected = {
        readable: false,
        fileExists: false,
        sizeBytes: asset.size || src.sizeBytes || 0,
        actualFormat: "UNKNOWN",
        lossless: false,
        warnings: [],
        errors: ["Audio asset lacks a private storage reference on disk."],
      };
    } else {
      inspected = inspectAudioBuffer(Buffer.alloc(0));
      inspected.errors = ["Track is missing an attached private audio asset."];
    }

    const rawIsrc = src.isrc || "";
    const isrcCheck = validateIsrcCode(rawIsrc);
    const trackIsrcMeta = (release as any).identifierMetadata?.tracks?.[src.trackId];
    const topIsrcMeta =
      effectiveTrackSources.length === 1 ? (release as any).identifierMetadata : undefined;
    const isrcOrigin = resolveIdentifierOrigin({
      present: isrcCheck.present,
      valid: isrcCheck.valid,
      source: trackIsrcMeta?.isrcSource || topIsrcMeta?.isrcSource,
      confirmed: Boolean(trackIsrcMeta?.isrcConfirmed || topIsrcMeta?.isrcConfirmed),
    });

    const warnings = [...inspected.warnings];
    if (inspected.readable && inspected.sampleRateHz && inspected.sampleRateHz < profile.audio.minSampleRateHz) {
      warnings.push(
        `Sample rate is ${inspected.sampleRateHz} Hz (minimum ${profile.audio.minSampleRateHz} Hz required).`
      );
    }
    if (
      inspected.lossless &&
      inspected.bitDepth &&
      !profile.audio.acceptedBitDepths.includes(inspected.bitDepth)
    ) {
      warnings.push(
        `Bit depth is ${inspected.bitDepth}-bit; distributors typically require ${profile.audio.acceptedBitDepths.join("-bit or ")}-bit PCM.`
      );
    }
    if (inspected.durationSeconds !== undefined && inspected.durationSeconds > 0 && inspected.durationSeconds < 10) {
      warnings.push(`Audio duration is very short (${inspected.durationSeconds}s); verify this is the full master.`);
    }

    return {
      trackId: src.trackId,
      trackNumber: src.trackNumber,
      title: src.title,
      fileName: src.fileName,
      formatDetected: inspected.actualFormat,
      lossless: inspected.lossless,
      sampleRateHz: inspected.sampleRateHz,
      bitDepth: inspected.bitDepth,
      channels: inspected.channels,
      durationSeconds: inspected.durationSeconds ?? src.durationSeconds,
      sizeBytes: inspected.sizeBytes || src.sizeBytes,
      readable: inspected.readable,
      fileExists: inspected.fileExists,
      sha256Matches: inspected.sha256Matches,
      isrc: isrcCheck.normalized,
      isrcStatus: isrcOrigin,
      isrcValid: isrcCheck.valid,
      warnings,
      errors: inspected.errors,
    };
  });

  const expectedRange = getExpectedTrackRange(release.releaseType);
  const allReadable = trackSummaries.length > 0 && trackSummaries.every((t) => t.readable && t.fileExists);
  const allLossless = trackSummaries.length > 0 && trackSummaries.every((t) => t.lossless);

  if (trackSummaries.length === 0) {
    checks.push({
      id: "audio_master_presence",
      category: "audio",
      title: "Master Audio Track(s)",
      status: "needs_attention",
      critical: true,
      summary: "No master audio files are attached to this release.",
      whyItMatters: "Commercial distribution requires verified lossless master audio for every track in the release.",
      whatNeedsCorrection: "Upload at least 1 lossless WAV or FLAC master audio file inside the Release audio section.",
      whereToFix: {
        screenLabel: "Releases · Release Music & Private Audio Vault",
        sectionTarget: "releases",
        actionHint: "Use 'Upload Track(s)' to attach your WAV or FLAC master(s).",
      },
      distributorDependency: "universal",
    });
  } else {
    // Track count vs Release Type
    const countTooLow = trackSummaries.length < expectedRange.min;
    const countTooHigh = expectedRange.max !== null && trackSummaries.length > expectedRange.max;
    if (countTooLow || countTooHigh) {
      checks.push({
        id: "audio_track_count",
        category: "audio",
        title: "Track Count vs. Release Format",
        status: "needs_attention",
        critical: true,
        summary: `Release type is "${release.releaseType}" with ${trackSummaries.length} track(s) (expected ${expectedRange.label}).`,
        whyItMatters: "Distributors enforce strict Single / EP / Album track count classifications and may reject mismatched types.",
        whatNeedsCorrection: countTooLow
          ? `Upload additional tracks for ${release.releaseType} or change the release type.`
          : `Switch release type to EP/Album or remove extra tracks.`,
        whereToFix: {
          screenLabel: "Releases · Edit Details & Tracklist",
          sectionTarget: "releases",
          actionHint: "Adjust release type or upload missing tracks.",
        },
        distributorDependency: "distributor_specific",
        distributorNote: "DSP stores classify Single (1–3 tracks), EP (2–6 tracks), and Album (7+ tracks).",
      });
    } else {
      checks.push({
        id: "audio_track_count",
        category: "audio",
        title: "Track Count vs. Release Format",
        status: "ready",
        critical: true,
        summary: `${trackSummaries.length} track(s) match "${release.releaseType}" (${expectedRange.label}).`,
        whyItMatters: "Consistent track count avoids store classification errors.",
        whereToFix: {
          screenLabel: "Releases · Tracklist",
          sectionTarget: "releases",
          actionHint: "No action needed.",
        },
        distributorDependency: "universal",
      });
    }

    // Audio integrity & lossless WAV/FLAC + sample rate / bit depth inspection
    const brokenTracks = trackSummaries.filter((t) => !t.readable || !t.fileExists || t.errors.length > 0);
    const lossyTracks = trackSummaries.filter((t) => t.readable && !t.lossless);
    const badSpecTracks = trackSummaries.filter(
      (t) =>
        t.readable &&
        t.lossless &&
        ((t.sampleRateHz !== undefined && t.sampleRateHz < profile.audio.minSampleRateHz) ||
          (t.bitDepth !== undefined && !profile.audio.acceptedBitDepths.includes(t.bitDepth)))
    );

    if (brokenTracks.length > 0) {
      checks.push({
        id: "audio_integrity",
        category: "audio",
        title: "Audio File Integrity & Format Detection",
        status: "needs_attention",
        critical: true,
        summary: `${brokenTracks.length} track(s) failed binary header or storage integrity inspection (${brokenTracks[0].title}: ${brokenTracks[0].errors[0]}).`,
        whyItMatters: "Missing, truncated, or spoofed audio headers fail distributor ingestion.",
        whatNeedsCorrection: "Re-upload valid audio files for the flagged track(s).",
        whereToFix: {
          screenLabel: "Releases · Release Music & Private Audio Vault",
          sectionTarget: "releases",
          actionHint: "Click 'Replace' beside any flagged track.",
        },
        distributorDependency: "universal",
      });
    } else if (lossyTracks.length > 0) {
      checks.push({
        id: "audio_lossless_format",
        category: "audio",
        title: "Lossless Master Format (WAV / FLAC)",
        status: "needs_attention",
        critical: true,
        summary: `${lossyTracks.length} track(s) use compressed lossy audio (${lossyTracks.map((t) => `${t.title}: ${t.formatDetected}`).join(", ")}).`,
        whyItMatters:
          "MP3/M4A/AAC files are fine for workspace playback, but accredited DDEX distributors require uncompressed PCM WAV or lossless FLAC masters.",
        whatNeedsCorrection: "Replace lossy track(s) with uncompressed 16-bit or 24-bit WAV (or FLAC) at >= 44.1 kHz.",
        whereToFix: {
          screenLabel: "Releases · Release Music & Private Audio Vault",
          sectionTarget: "releases",
          actionHint: "Click 'Replace' on the track row and upload the lossless WAV/FLAC master.",
        },
        distributorDependency: "universal",
      });
    } else if (badSpecTracks.length > 0) {
      checks.push({
        id: "audio_lossless_format",
        category: "audio",
        title: "Lossless Master Spec (Sample Rate & Bit Depth)",
        status: "needs_attention",
        critical: true,
        summary: `${badSpecTracks.length} track(s) do not meet ${profile.audio.minSampleRateHz / 1000} kHz / ${profile.audio.acceptedBitDepths.join("-bit or ")}-bit PCM requirements (${badSpecTracks[0].warnings[0] || "Check audio export settings"}).`,
        whyItMatters: "Low sample rates (<44.1 kHz) or 32-bit float WAV exports are routinely rejected by DSP ingestion systems.",
        whatNeedsCorrection: "Re-export master audio as 44.1 kHz or 48 kHz, 16-bit or 24-bit integer PCM WAV or FLAC.",
        whereToFix: {
          screenLabel: "Releases · Release Music & Private Audio Vault",
          sectionTarget: "releases",
          actionHint: "Replace the track with a 44.1kHz+ 16/24-bit WAV or FLAC export.",
        },
        distributorDependency: "distributor_specific",
        distributorNote: `Target profile requires >= ${profile.audio.minSampleRateHz} Hz and ${profile.audio.acceptedBitDepths.join("/")}-bit.`,
      });
    } else {
      const sampleSummary = trackSummaries
        .map(
          (t) =>
            `${t.formatDetected}${t.sampleRateHz ? ` ${(t.sampleRateHz / 1000).toFixed(1)}kHz` : ""}${t.bitDepth ? `/${t.bitDepth}-bit` : ""}${t.durationSeconds ? ` (${Math.round(t.durationSeconds)}s)` : ""}`
        )
        .slice(0, 2)
        .join(", ");
      checks.push({
        id: "audio_lossless_format",
        category: "audio",
        title: "Lossless Master Audio & Specs",
        status: "ready",
        critical: true,
        summary: `All ${trackSummaries.length} track(s) verified lossless & readable (${sampleSummary}${trackSummaries.length > 2 ? ", ..." : ""}).`,
        whyItMatters: "Verified lossless masters ensure high-fidelity DSP encoding and prevent QC rejections.",
        whereToFix: {
          screenLabel: "Releases · Release Music & Private Audio Vault",
          sectionTarget: "releases",
          actionHint: "No action needed.",
        },
        distributorDependency: "universal",
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. RELEASE METADATA, SEQUENCE, EXPLICIT & LANGUAGE
  // ---------------------------------------------------------------------------
  const missingMeta: string[] = [];
  if (!String(release.title || "").trim()) missingMeta.push("release title");
  if (!String(release.artistName || "").trim()) missingMeta.push("primary artist name");
  if (!String(release.genre || "").trim()) missingMeta.push("primary genre");

  if (missingMeta.length > 0) {
    checks.push({
      id: "metadata_core",
      category: "metadata",
      title: "Core Release Metadata",
      status: "needs_attention",
      critical: true,
      summary: `Missing required release field(s): ${missingMeta.join(", ")}.`,
      whyItMatters: "DSP storefronts index releases by title, primary artist, and genre.",
      whatNeedsCorrection: `Fill in ${missingMeta.join(", ")}.`,
      whereToFix: {
        screenLabel: "Releases · Edit Details",
        sectionTarget: "releases",
        actionHint: "Click 'Edit Details' above the Launch Room to update core metadata.",
      },
      distributorDependency: "universal",
    });
  } else {
    checks.push({
      id: "metadata_core",
      category: "metadata",
      title: "Core Release Metadata",
      status: "ready",
      critical: true,
      summary: `"${release.title}" by ${release.artistName} (${release.releaseType} · ${release.genre})${Array.isArray(release.featuredArtists) && release.featuredArtists.length ? ` · feat. ${release.featuredArtists.join(", ")}` : ""}.`,
      whyItMatters: "Primary artist, title, format, and genre match catalog submission fields.",
      whereToFix: {
        screenLabel: "Releases · Edit Details",
        sectionTarget: "releases",
        actionHint: "No action needed.",
      },
      distributorDependency: "universal",
    });
  }

  // Release Date & Lead Time
  const dateStr = String(release.releaseDate || "").trim();
  const parsedDateMs = dateStr ? Date.parse(`${dateStr}T00:00:00Z`) : NaN;
  if (!dateStr || Number.isNaN(parsedDateMs)) {
    checks.push({
      id: "metadata_schedule",
      category: "metadata",
      title: "Release Date & Pitch Window",
      status: "needs_attention",
      critical: true,
      summary: "Release date is missing or invalid.",
      whyItMatters: "Distributors require a target street date and typically 14–21 days lead time for editorial playlist pitching.",
      whatNeedsCorrection: "Set a valid release date in Release Scheduling.",
      whereToFix: {
        screenLabel: "Releases · Reschedule Release Date",
        sectionTarget: "releases",
        actionHint: "Use 'Reschedule' or update release date.",
      },
      distributorDependency: "universal",
    });
  } else {
    const daysOut = Math.ceil((parsedDateMs - Date.now()) / 86400000);
    if (daysOut >= 0 && daysOut < profile.metadataAndRights.minimumReleaseLeadDays) {
      checks.push({
        id: "metadata_schedule",
        category: "metadata",
        title: "Release Date & Pitch Window",
        status: "requires_confirmation",
        critical: false,
        summary: `Release date (${dateStr}) is ${daysOut} day(s) away (profile suggests >= ${profile.metadataAndRights.minimumReleaseLeadDays} days).`,
        whyItMatters: "Short lead times risk missing Spotify for Artists editorial pitch cutoffs and store ingestion buffers.",
        whatNeedsCorrection: "Confirm your target date or reschedule >= 14–21 days ahead if pitching editorial playlists.",
        whereToFix: {
          screenLabel: "Releases · Reschedule",
          sectionTarget: "releases",
          actionHint: "Review date via 'Reschedule' or confirm fast turnaround with your chosen distributor.",
        },
        distributorDependency: "distributor_specific",
        distributorNote: `Recommended lead window: ${profile.metadataAndRights.minimumReleaseLeadDays} days.`,
      });
    } else {
      checks.push({
        id: "metadata_schedule",
        category: "metadata",
        title: "Release Date & Pitch Window",
        status: "ready",
        critical: true,
        summary:
          daysOut < 0
            ? `Release date recorded (${dateStr}, past/live catalog date).`
            : `Scheduled for ${dateStr} (${daysOut} days lead time).`,
        whyItMatters: "Date meets release scheduling and DSP pitch window planning.",
        whereToFix: {
          screenLabel: "Releases · Reschedule",
          sectionTarget: "releases",
          actionHint: "No action needed.",
        },
        distributorDependency: "universal",
      });
    }
  }

  // Track sequence & title hygiene
  if (trackSummaries.length > 0) {
    const nums = trackSummaries.map((t) => t.trackNumber);
    const hasDuplicates = new Set(nums).size !== nums.length;
    const isContiguous = nums.every((n, idx) => n === idx + 1);
    const untitled = trackSummaries.filter((t) => !String(t.title || "").trim());
    if (untitled.length > 0 || hasDuplicates || !isContiguous) {
      checks.push({
        id: "metadata_track_sequence",
        category: "metadata",
        title: "Track Titles & Sequencing",
        status: "needs_attention",
        critical: true,
        summary: untitled.length
          ? `${untitled.length} track(s) are missing titles.`
          : "Track numbering contains gaps or duplicates.",
        whyItMatters: "Stores require contiguous 1..N track numbering and finalized track titles.",
        whatNeedsCorrection: "Rename untitled tracks or reorder track sequence cleanly 1..N.",
        whereToFix: {
          screenLabel: "Releases · Tracklist Ordering",
          sectionTarget: "releases",
          actionHint: "Use Rename or track Up/Down arrows on the release tracklist.",
        },
        distributorDependency: "universal",
      });
    } else {
      checks.push({
        id: "metadata_track_sequence",
        category: "metadata",
        title: "Track Titles & Sequencing",
        status: "ready",
        critical: true,
        summary: `All ${trackSummaries.length} track(s) titled and ordered sequentially (1–${trackSummaries.length}).`,
        whyItMatters: "Clean track sequencing ensures accurate store playback order.",
        whereToFix: {
          screenLabel: "Releases · Tracklist",
          sectionTarget: "releases",
          actionHint: "No action needed.",
        },
        distributorDependency: "universal",
      });
    }
  }

  // Explicit content & Primary language metadata
  const explicitContent = parseExplicitContent(release);
  const primaryLanguage = parsePrimaryLanguage(release);
  if (explicitContent === "unknown" || !primaryLanguage) {
    const missingItems: string[] = [];
    if (explicitContent === "unknown") missingItems.push("Explicit vs. Clean declaration");
    if (!primaryLanguage) missingItems.push("Primary language");
    checks.push({
      id: "metadata_advisory_language",
      category: "metadata",
      title: "Explicit Content & Primary Language",
      status: explicitContent === "unknown" && primaryLanguage ? "requires_confirmation" : "needs_attention",
      critical: false,
      summary: `Unconfirmed release compliance fields: ${missingItems.join(" and ")}.`,
      whyItMatters:
        "Apple Music, Spotify, and DDEX feeds require an explicit/clean tag and primary vocal/metadata language before delivery.",
      whatNeedsCorrection:
        "Set Explicit Content ('Clean' or 'Explicit') and Primary Language directly inside the Readiness Inspector below.",
      whereToFix: {
        screenLabel: "Release Launch Room · Readiness Details",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "Select Clean/Explicit and enter the release language in Readiness Controls.",
      },
      distributorDependency: "universal",
    });
  } else {
    checks.push({
      id: "metadata_advisory_language",
      category: "metadata",
      title: "Explicit Content & Primary Language",
      status: "ready",
      critical: false,
      summary: `Marked "${explicitContent === "explicit" ? "Explicit" : "Clean / Non-Explicit"}" · Language: ${primaryLanguage}.`,
      whyItMatters: "Prevents parental-advisory compliance holds on Apple Music and Spotify.",
      whereToFix: {
        screenLabel: "Release Launch Room · Readiness Details",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "No action needed.",
      },
      distributorDependency: "universal",
    });
  }

  // ---------------------------------------------------------------------------
  // 4. IDENTIFIERS (UPC / EAN & PER-TRACK ISRC — ZERO FABRICATION)
  // ---------------------------------------------------------------------------
  const upcCheck = validateUpcOrEanCode(release.upc);
  const idMeta = (release as any).identifierMetadata || {};
  const upcOrigin = resolveIdentifierOrigin({
    present: upcCheck.present,
    valid: upcCheck.valid,
    source: idMeta.upcSource,
    confirmed: Boolean(idMeta.upcConfirmed),
  });

  if (upcOrigin === "invalid") {
    checks.push({
      id: "identifier_upc",
      category: "identifiers",
      title: "Release Barcode (UPC / EAN)",
      status: "needs_attention",
      critical: true,
      summary: `UPC/EAN "${upcCheck.normalized}" is invalid: ${upcCheck.error}`,
      whyItMatters: "An invalid GS1 barcode or check-digit typo causes immediate aggregator rejection.",
      whatNeedsCorrection: "Correct the 12-digit UPC-A or 13-digit EAN-13 number, or leave blank if your distributor assigns one.",
      whereToFix: {
        screenLabel: "Release Launch Room · Identifiers",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "Fix or clear UPC in Readiness Controls or Release Builder.",
      },
      distributorDependency: "universal",
    });
  } else if (upcOrigin === "missing") {
    checks.push({
      id: "identifier_upc",
      category: "identifiers",
      title: "Release Barcode (UPC / EAN)",
      status: profile.metadataAndRights.canAssignUpcIfMissing ? "requires_confirmation" : "needs_attention",
      critical: !profile.metadataAndRights.canAssignUpcIfMissing,
      summary: "No UPC/EAN recorded yet (KeedoHub does not invent or issue barcodes).",
      whyItMatters: "Every release container requires a unique UPC/EAN for DSP catalog tracking and charting.",
      whatNeedsCorrection: profile.metadataAndRights.canAssignUpcIfMissing
        ? "Confirm whether your distributor will issue a UPC on submission, or enter your existing UPC/EAN."
        : "Enter your GS1-issued or distributor-provided 12/13-digit UPC/EAN.",
      whereToFix: {
        screenLabel: "Release Launch Room · Identifiers",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "Enter an issued UPC/EAN if migrating catalog, or note distributor assignment.",
      },
      distributorDependency: "distributor_specific",
      distributorNote: profile.metadataAndRights.canAssignUpcIfMissing
        ? "Many distributors assign a free UPC during submission."
        : `Profile '${profile.name}' requires a pre-existing UPC/EAN.`,
    });
  } else if (upcOrigin === "artist_supplied") {
    checks.push({
      id: "identifier_upc",
      category: "identifiers",
      title: "Release Barcode (UPC / EAN)",
      status: "requires_confirmation",
      critical: false,
      summary: `Artist-supplied ${upcCheck.formatKind} (${upcCheck.normalized}) passes GS1 check-digit format validation.`,
      whyItMatters: "Format checks cannot prove registrar uniqueness; confirm this barcode belongs exclusively to this release.",
      whatNeedsCorrection: "Mark UPC confirmed once verified against your GS1 or distributor certificate.",
      whereToFix: {
        screenLabel: "Release Launch Room · Identifiers",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "Toggle 'Verified / Distributor-Assigned' confirmation if already checked.",
      },
      distributorDependency: "universal",
    });
  } else {
    checks.push({
      id: "identifier_upc",
      category: "identifiers",
      title: "Release Barcode (UPC / EAN)",
      status: "ready",
      critical: true,
      summary: `${upcOrigin === "distributor_assigned" ? "Distributor-assigned" : "Confirmed"} ${upcCheck.formatKind}: ${upcCheck.normalized}.`,
      whyItMatters: "Validates GS1 barcode format for DSP ingestion.",
      whereToFix: {
        screenLabel: "Release Launch Room · Identifiers",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "No action needed.",
      },
      distributorDependency: "universal",
    });
  }

  // Per-track ISRC evaluation
  const invalidIsrcTracks = trackSummaries.filter((t) => t.isrcStatus === "invalid");
  const missingIsrcTracks = trackSummaries.filter((t) => t.isrcStatus === "missing");
  const unconfirmedIsrcTracks = trackSummaries.filter((t) => t.isrcStatus === "artist_supplied");
  const verifiedIsrcCount = trackSummaries.filter(
    (t) => t.isrcStatus === "verified" || t.isrcStatus === "distributor_assigned"
  ).length;

  // Also check top-level release.isrc when trackSummaries is empty
  const topIsrcCheck = validateIsrcCode(release.isrc);
  const topIsrcOrigin = resolveIdentifierOrigin({
    present: topIsrcCheck.present,
    valid: topIsrcCheck.valid,
    source: idMeta.isrcSource,
    confirmed: Boolean(idMeta.isrcConfirmed),
  });

  if (invalidIsrcTracks.length > 0 || (trackSummaries.length === 0 && topIsrcOrigin === "invalid")) {
    const firstBad = invalidIsrcTracks[0];
    checks.push({
      id: "identifier_isrc",
      category: "identifiers",
      title: "Track ISRC Codes",
      status: "needs_attention",
      critical: true,
      summary: firstBad
        ? `Track ${firstBad.trackNumber} ("${firstBad.title}") has invalid ISRC "${firstBad.isrc}".`
        : `Release ISRC "${topIsrcCheck.normalized}" fails ISO 3901 format validation.`,
      whyItMatters: "Malformed ISRCs break royalty attribution and cause ingestion failures.",
      whatNeedsCorrection: "Use valid 12-character ISO 3901 format (e.g. US-ABC-26-00001) or clear until assigned.",
      whereToFix: {
        screenLabel: "Release Launch Room · Track ISRCs",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "Edit per-track ISRC codes below.",
      },
      distributorDependency: "universal",
    });
  } else if (
    missingIsrcTracks.length > 0 ||
    (trackSummaries.length === 0 && topIsrcOrigin === "missing")
  ) {
    const missingCount = trackSummaries.length > 0 ? missingIsrcTracks.length : 1;
    checks.push({
      id: "identifier_isrc",
      category: "identifiers",
      title: "Track ISRC Codes",
      status: profile.metadataAndRights.canAssignIsrcIfMissing ? "requires_confirmation" : "needs_attention",
      critical: !profile.metadataAndRights.canAssignIsrcIfMissing,
      summary: `${missingCount} track(s) have no ISRC assigned yet (KeedoHub never invents ISRCs).`,
      whyItMatters: "Each individual recording requires a unique ISRC to track DSP streams, royalties, and YouTube Art Tracks.",
      whatNeedsCorrection: profile.metadataAndRights.canAssignIsrcIfMissing
        ? "Leave blank if your distributor issues free ISRCs upon upload, or enter existing ISRC codes for re-releases."
        : "Supply valid ISO 3901 ISRCs for every track.",
      whereToFix: {
        screenLabel: "Release Launch Room · Track ISRCs",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "Enter existing ISRCs per track or confirm your distributor will assign them.",
      },
      distributorDependency: "distributor_specific",
      distributorNote: profile.metadataAndRights.canAssignIsrcIfMissing
        ? "Most distributors auto-issue ISRCs if left blank."
        : `Profile '${profile.name}' expects artist/label-supplied ISRCs.`,
    });
  } else if (
    unconfirmedIsrcTracks.length > 0 ||
    (trackSummaries.length === 0 && topIsrcOrigin === "artist_supplied")
  ) {
    checks.push({
      id: "identifier_isrc",
      category: "identifiers",
      title: "Track ISRC Codes",
      status: "requires_confirmation",
      critical: false,
      summary: `${trackSummaries.length > 0 ? unconfirmedIsrcTracks.length : 1} track ISRC(s) entered by artist (valid ISO 3901 format, awaiting registrar confirmation).`,
      whyItMatters: "Confirm each artist-supplied ISRC matches the official registrant assignment for that exact audio recording.",
      whatNeedsCorrection: "Confirm each ISRC matches your registrant log or distributor record.",
      whereToFix: {
        screenLabel: "Release Launch Room · Track ISRCs",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "Confirm verified/distributor-assigned ISRC status.",
      },
      distributorDependency: "universal",
    });
  } else {
    checks.push({
      id: "identifier_isrc",
      category: "identifiers",
      title: "Track ISRC Codes",
      status: "ready",
      critical: true,
      summary: `All ${Math.max(1, trackSummaries.length)} track ISRC code(s) pass ISO 3901 format validation and confirmation.`,
      whyItMatters: "Consistent ISRC tracking preserves stream counts and reporting continuity.",
      whereToFix: {
        screenLabel: "Release Launch Room · Track ISRCs",
        sectionTarget: "releases",
        releaseTab: "readiness",
        actionHint: "No action needed.",
      },
      distributorDependency: "universal",
    });
  }

  // ---------------------------------------------------------------------------
  // 5. INDEPENDENT RIGHTS & COLLABORATORS (MASTER VS COMPOSITION/PUBLISHING)
  // ---------------------------------------------------------------------------
  const rawSplits = release.splits && typeof release.splits === "object" ? (release.splits as any) : {};
  const splitRows: any[] = Array.isArray(rawSplits.splitsList) ? rawSplits.splitsList : [];
  const splitsExecuted = Boolean(rawSplits.isExecuted);
  const globalDisputed = Boolean(rawSplits.disputed || rawSplits.ownershipStatus === "disputed");
  const masterDisputed = Boolean(globalDisputed || rawSplits.masterDisputed);
  const publishingDisputed = Boolean(globalDisputed || rawSplits.publishingDisputed);

  // 5A. Master Recording Ownership & Royalty Splits (INDEPENDENT)
  const hasMasterData =
    splitRows.length > 0 &&
    splitRows.some((r) => r && r.masterPercentage !== undefined && r.masterPercentage !== null && r.masterPercentage !== "");
  const invalidMasterRow = splitRows.some(
    (r) => !String(r?.name || "").trim() || typeof r?.masterPercentage !== "number" || r.masterPercentage < 0
  );
  const masterTotal = hasMasterData
    ? Number(
        splitRows
          .reduce((acc, r) => acc + (typeof r?.masterPercentage === "number" ? r.masterPercentage : 0), 0)
          .toFixed(2)
      )
    : null;
  const masterBalanced = masterTotal !== null && Math.abs(masterTotal - 100) <= 0.01;

  let masterStatus: ReadinessCheckStatus;
  let masterDisclosure: string;
  if (!hasMasterData) {
    masterStatus = "requires_confirmation";
    masterDisclosure =
      "Master recording ownership & splits are not documented. KeedoHub never assumes 100% sole ownership—confirm all master holders before release.";
    checks.push({
      id: "rights_master_splits",
      category: "rights_master",
      title: "Master Recording Ownership & Splits",
      status: "requires_confirmation",
      critical: true,
      summary: "Master recording splits have not been declared for this release.",
      whyItMatters:
        "Master rights govern sound recording royalty payouts. Undocumented splits or uncredited producers risk takedowns and payout freezes.",
      whatNeedsCorrection:
        "Document all master rights holders (including sole 100% artist ownership if applicable) in Splits & Royalties.",
      whereToFix: {
        screenLabel: "Documents / Release Splits",
        sectionTarget: "documents",
        actionHint: "Open Splits Calculator or Documents → Split Sheet to record master shares.",
      },
      distributorDependency: "universal",
    });
  } else if (masterDisputed) {
    masterStatus = "requires_confirmation";
    masterDisclosure =
      "Master recording ownership is flagged as disputed. Resolve split percentages and obtain agreement before distribution.";
    checks.push({
      id: "rights_master_splits",
      category: "rights_master",
      title: "Master Recording Ownership & Splits",
      status: "requires_confirmation",
      critical: true,
      summary: "Master ownership is marked as disputed or pending resolution.",
      whyItMatters: "Distributors freeze royalties and remove releases subject to unresolved ownership claims.",
      whatNeedsCorrection: "Resolve contributor master shares and clear the dispute flag once mutually agreed.",
      whereToFix: {
        screenLabel: "Documents / Release Splits",
        sectionTarget: "documents",
        actionHint: "Review contributor shares and update split agreement status.",
      },
      distributorDependency: "universal",
    });
  } else if (invalidMasterRow || !masterBalanced) {
    masterStatus = "needs_attention";
    masterDisclosure = `Master splits sum to ${masterTotal ?? 0}% across ${splitRows.length} collaborator(s); must total exactly 100%.`;
    checks.push({
      id: "rights_master_splits",
      category: "rights_master",
      title: "Master Recording Ownership & Splits",
      status: "needs_attention",
      critical: true,
      summary: invalidMasterRow
        ? "One or more master split rows are missing a collaborator name or valid percentage."
        : `Master royalty shares currently total ${masterTotal}% instead of 100%.`,
      whyItMatters: "Split-pay distributors and accounting sheets require master shares to total 100%.",
      whatNeedsCorrection: "Adjust master percentages cleanly so total master ownership equals 100%.",
      whereToFix: {
        screenLabel: "Documents / Splits Calculator",
        sectionTarget: "documents",
        actionHint: "Open Splits & Royalties and balance Master % to 100%.",
      },
      distributorDependency: "universal",
    });
  } else if (!splitsExecuted) {
    masterStatus = "requires_confirmation";
    masterDisclosure =
      "Master splits balance arithmetically to 100%, pending written split-sheet execution/confirmation. KeedoHub does not verify legal master ownership.";
    checks.push({
      id: "rights_master_splits",
      category: "rights_master",
      title: "Master Recording Ownership & Splits",
      status: "requires_confirmation",
      critical: false,
      summary: `Master splits total 100% across ${splitRows.length} collaborator(s), awaiting written agreement confirmation.`,
      whyItMatters: "100% arithmetic totals do not establish legal chain-of-title without signed/executed collaborator acknowledgment.",
      whatNeedsCorrection: "Confirm signed collaborator split sheet is executed and filed.",
      whereToFix: {
        screenLabel: "Documents / Splits Agreement",
        sectionTarget: "documents",
        actionHint: "Generate/review split agreement in Documents and mark executed once signed.",
      },
      distributorDependency: "universal",
    });
  } else {
    masterStatus = "ready";
    masterDisclosure =
      "Master splits total 100% and split agreement is marked executed by workspace collaborators (Note: artist remains legally responsible for chain-of-title).";
    checks.push({
      id: "rights_master_splits",
      category: "rights_master",
      title: "Master Recording Ownership & Splits",
      status: "ready",
      critical: true,
      summary: `100% master splits documented across ${splitRows.length} collaborator(s) with split sheet marked executed.`,
      whyItMatters: "Clean master split documentation supports transparent distributor accounting.",
      whereToFix: {
        screenLabel: "Documents / Splits Agreement",
        sectionTarget: "documents",
        actionHint: "No action needed.",
      },
      distributorDependency: "universal",
    });
  }

  // 5B. Composition / Songwriting & Publishing Splits (INDEPENDENT)
  const hasPubData =
    splitRows.length > 0 &&
    splitRows.some((r) => r && r.publishingPercentage !== undefined && r.publishingPercentage !== null && r.publishingPercentage !== "");
  const invalidPubRow = splitRows.some(
    (r) => !String(r?.name || "").trim() || typeof r?.publishingPercentage !== "number" || r.publishingPercentage < 0
  );
  const pubTotal = hasPubData
    ? Number(
        splitRows
          .reduce((acc, r) => acc + (typeof r?.publishingPercentage === "number" ? r.publishingPercentage : 0), 0)
          .toFixed(2)
      )
    : null;
  const pubBalanced = pubTotal !== null && Math.abs(pubTotal - 100) <= 0.01;
  const writersListed =
    Boolean(String(release.songwriter || "").trim()) ||
    Boolean(release.lyrics && Array.isArray((release.lyrics as any).writers) && (release.lyrics as any).writers.length > 0);

  let pubStatus: ReadinessCheckStatus;
  let pubDisclosure: string;
  if (!hasPubData) {
    pubStatus = "requires_confirmation";
    pubDisclosure = writersListed
      ? "Songwriters are noted in credits, but composition/publishing split percentages have not been documented separately from master shares."
      : "Composition & publishing ownership splits have not been documented. Never infer publishing from master splits.";
    checks.push({
      id: "rights_publishing_splits",
      category: "rights_publishing",
      title: "Composition & Publishing Ownership Splits",
      status: "requires_confirmation",
      critical: true,
      summary: "Composition/publishing splits are not yet documented separately from master recording splits.",
      whyItMatters:
        "Master rights and composition/publishing rights are distinct legal copyrights. DSP distribution does not automatically register PRO/mechanical publishing splits.",
      whatNeedsCorrection:
        "Document songwriter/producer publishing shares (100% total) and PRO/IPI affiliations.",
      whereToFix: {
        screenLabel: "Documents / Splits Calculator",
        sectionTarget: "documents",
        actionHint: "Enter independent Publishing % alongside IPI/PRO details in Splits.",
      },
      distributorDependency: "universal",
    });
  } else if (publishingDisputed) {
    pubStatus = "requires_confirmation";
    pubDisclosure =
      "Composition/publishing ownership is flagged as disputed. Resolve songwriter/publisher percentages before commercialization.";
    checks.push({
      id: "rights_publishing_splits",
      category: "rights_publishing",
      title: "Composition & Publishing Ownership Splits",
      status: "requires_confirmation",
      critical: true,
      summary: "Composition / publishing ownership is flagged as disputed.",
      whyItMatters: "Publishing disputes can trigger mechanical/performance royalty holds with PROs and CMOs.",
      whatNeedsCorrection: "Resolve publishing split disagreements and clear the dispute status.",
      whereToFix: {
        screenLabel: "Documents / Splits Agreement",
        sectionTarget: "documents",
        actionHint: "Update composition splits after collaborator resolution.",
      },
      distributorDependency: "universal",
    });
  } else if (invalidPubRow || !pubBalanced) {
    pubStatus = "needs_attention";
    pubDisclosure = `Composition/publishing splits total ${pubTotal ?? 0}% across ${splitRows.length} collaborator(s); must equal 100%.`;
    checks.push({
      id: "rights_publishing_splits",
      category: "rights_publishing",
      title: "Composition & Publishing Ownership Splits",
      status: "needs_attention",
      critical: true,
      summary: invalidPubRow
        ? "One or more publishing split rows are missing a writer name or valid percentage."
        : `Publishing splits total ${pubTotal}% instead of 100%.`,
      whyItMatters: "PROs (ASCAP, BMI, PRS, MCSN, SAMRO) and mechanical societies require composition shares totaling 100%.",
      whatNeedsCorrection: "Balance publishing shares cleanly to 100% independently of master shares.",
      whereToFix: {
        screenLabel: "Documents / Splits Calculator",
        sectionTarget: "documents",
        actionHint: "Balance Publishing % column to 100%.",
      },
      distributorDependency: "universal",
    });
  } else if (!splitsExecuted) {
    pubStatus = "requires_confirmation";
    pubDisclosure =
      "Publishing splits total 100% arithmetically, awaiting collaborator confirmation and external PRO work registration. KeedoHub is not a PRO or publishing administrator.";
    checks.push({
      id: "rights_publishing_splits",
      category: "rights_publishing",
      title: "Composition & Publishing Ownership Splits",
      status: "requires_confirmation",
      critical: false,
      summary: `Publishing splits balance to 100% across ${splitRows.length} contributor(s); confirm PRO/IPI details and written split execution.`,
      whyItMatters:
        "Standard audio distribution delivers masters only; composition royalties require separate PRO/mechanical registration.",
      whatNeedsCorrection: "Confirm split execution and register the musical work directly with your PRO / CMO.",
      whereToFix: {
        screenLabel: "Documents / Splits Agreement",
        sectionTarget: "documents",
        actionHint: "Finalize split sheet and confirm IPI numbers.",
      },
      distributorDependency: "universal",
    });
  } else {
    pubStatus = "ready";
    pubDisclosure =
      "Composition/publishing splits total 100% with executed split documentation (Register works separately with your PRO/CMO).";
    checks.push({
      id: "rights_publishing_splits",
      category: "rights_publishing",
      title: "Composition & Publishing Ownership Splits",
      status: "ready",
      critical: false,
      summary: `100% publishing splits documented (${splitRows.length} contributor(s)); confirm external PRO registration.`,
      whyItMatters: "Separate composition tracking keeps songwriter/producer shares clear ahead of PRO registration.",
      whereToFix: {
        screenLabel: "Documents / Splits Agreement",
        sectionTarget: "documents",
        actionHint: "No workspace edit needed; register track work with your PRO.",
      },
      distributorDependency: "universal",
    });
  }

  // ---------------------------------------------------------------------------
  // 5C. DESTINATIONS & DELIVERY REQUIREMENTS (DISTINCT FROM ACCOUNT CONNECTION)
  // ---------------------------------------------------------------------------
  const targetPlatformsCount = Array.isArray(release.targetPlatforms)
    ? release.targetPlatforms.filter((p) => String(p || "").trim()).length
    : 0;
  const publicDestCount = [
    release.dspLinks?.spotify || release.smartLinks?.spotify,
    release.dspLinks?.appleMusic || release.smartLinks?.appleMusic,
    release.dspLinks?.youtube || release.smartLinks?.youtubeMusic || release.smartLinks?.youtube,
    release.dspLinks?.audiomack || release.smartLinks?.audiomack,
    release.dspLinks?.boomplay || release.smartLinks?.boomplay,
  ].filter((u) => typeof u === "string" && u.trim().length > 0).length;

  checks.push({
    id: "destinations_delivery_scope",
    category: "destinations",
    title: "Destination & Delivery Requirements",
    status:
      targetPlatformsCount > 0 || publicDestCount > 0
        ? "ready"
        : "requires_confirmation",
    critical: false,
    summary:
      publicDestCount > 0
        ? `${publicDestCount} public streaming destination link(s) saved. Note: public links are separate from distributor audio delivery.`
        : targetPlatformsCount > 0
        ? `${targetPlatformsCount} target store(s) selected for preparation. No distributor audio delivery is active until a partner is configured.`
        : "No target DSP stores selected yet. Choose target destinations during distribution prep.",
    whyItMatters:
      "Connecting an artist account, saving public store URLs, and delivering masters via an accredited distributor are separate workflows.",
    whatNeedsCorrection:
      targetPlatformsCount === 0 && publicDestCount === 0
        ? "Select target platforms (e.g. Spotify, Apple Music, YouTube Music) or attach verified public links once live."
        : undefined,
    whereToFix: {
      screenLabel: "Releases · Destinations & Links",
      sectionTarget: "releases",
      releaseTab: "links",
      actionHint: "Manage public streaming URLs separately from distributor delivery.",
    },
    distributorDependency: "distributor_specific",
    distributorNote:
      "Store delivery requires an accredited distributor partner configured server-side; promo assets never trigger distribution.",
  });

  // ---------------------------------------------------------------------------
  // 6. AGGREGATE COUNTS & HONEST OVERALL STATUS ROLLUP
  // ---------------------------------------------------------------------------
  const counts = {
    ready: checks.filter((c) => c.status === "ready").length,
    needs_attention: checks.filter((c) => c.status === "needs_attention").length,
    requires_confirmation: checks.filter((c) => c.status === "requires_confirmation").length,
    not_assessed: checks.filter((c) => c.status === "not_assessed").length,
    total: checks.length,
  };

  const hasCriticalNotAssessed = checks.some((c) => c.critical && c.status === "not_assessed");
  let overallStatus: ReadinessCheckStatus;
  if (counts.needs_attention > 0) {
    overallStatus = "needs_attention";
  } else if (counts.requires_confirmation > 0 || hasCriticalNotAssessed) {
    overallStatus = "requires_confirmation";
  } else if (counts.not_assessed === checks.length) {
    overallStatus = "not_assessed";
  } else if (counts.ready === checks.length) {
    overallStatus = "ready";
  } else {
    overallStatus = "requires_confirmation";
  }

  const blockingReasons = checks
    .filter((c) => c.status === "needs_attention" || (c.critical && c.status === "not_assessed"))
    .map((c) => `${c.title}: ${c.summary}`);

  const hasValidationError = checks.some((c) => {
    if (c.status !== "needs_attention") return false;
    // Distinguish format/technical validation errors from missing inputs
    const lower = `${c.id} ${c.summary}`.toLowerCase();
    return (
      lower.includes("invalid") ||
      lower.includes("unreadable") ||
      lower.includes("lossy") ||
      lower.includes("format") ||
      lower.includes("aspect") ||
      lower.includes("dimension") ||
      lower.includes("mismatch") ||
      lower.includes("corrupt") ||
      lower.includes("cmyk") ||
      lower.includes("webp") ||
      lower.includes("instead of 100%") ||
      lower.includes("total ")
    );
  });
  const hasMissingInfo = checks.some(
    (c) =>
      (c.status === "needs_attention" || (c.critical && c.status === "requires_confirmation") || (c.critical && c.status === "not_assessed"))
  );

  const readinessStage = computeDistributionLifecycleStage({
    distributionStatus: release.distributionStatus,
    hasValidationError,
    hasMissingInfo,
  });

  return {
    releaseId: release.id,
    workspaceId: release.workspaceId,
    releaseTitle: release.title,
    releaseType: release.releaseType,
    generatedAt: new Date().toISOString(),
    overallStatus,
    readinessStage,
    blockingReasons,
    profile,
    availableProfiles: listDistributorRequirementProfiles().map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
    })),
    counts,
    externalDistributionActive: false,
    liveSubmissionClaimed: false,
    connectedAccountsRequired: false,
    artwork: {
      present: coverPresent,
      source: coverSource,
      format: artworkFormat,
      width: artworkWidth,
      height: artworkHeight,
      aspectRatio: artworkAspect,
      colorSpace,
      colorProfileStatus,
      iccProfileName: storedInspection?.iccProfileName,
      sha256Matches: storedInspection?.sha256Matches,
      warnings: artworkWarnings,
      errors: artworkErrors,
    },
    audio: {
      trackCount: trackSummaries.length,
      expectedRangeLabel: expectedRange.label,
      allLossless,
      allReadable,
      tracks: trackSummaries,
    },
    identifiers: {
      upc: {
        value: upcCheck.normalized,
        status: upcOrigin,
        validFormat: upcCheck.valid,
        formatKind: upcCheck.formatKind,
      },
      isrcSummary: {
        tracksWithValidIsrc: trackSummaries.filter((t) => t.isrcValid).length,
        totalTracks: trackSummaries.length,
        missingCount: missingIsrcTracks.length,
        invalidCount: invalidIsrcTracks.length,
      },
    },
    metadata: {
      title: String(release.title || "").trim(),
      artistName: String(release.artistName || "").trim(),
      featuredArtists: Array.isArray(release.featuredArtists) ? release.featuredArtists : [],
      genre: String(release.genre || "").trim(),
      releaseType: String(release.releaseType || "").trim(),
      releaseDate: dateStr,
      explicitContent,
      primaryLanguage,
    },
    ownership: {
      master: {
        documented: hasMasterData,
        totalPercentage: masterTotal,
        balanced100: masterBalanced,
        collaboratorCount: splitRows.length,
        disputed: masterDisputed,
        executed: splitsExecuted,
        legalVerifiedByKeedoHub: false,
        collaboratorsRedacted: !includeCollab,
        ...(includeCollab && hasMasterData
          ? {
              collaborators: splitRows.map((r) => ({
                name: String(r?.name || "Unnamed collaborator"),
                role: String(r?.role || "Contributor"),
                percentage: Number(r?.masterPercentage || 0),
                ipiNumber: r?.ipiNumber ? String(r.ipiNumber) : undefined,
                proAffiliation: r?.proAffiliation ? String(r.proAffiliation) : undefined,
              })),
            }
          : {}),
        status: masterStatus,
        disclosure: masterDisclosure,
      },
      publishing: {
        documented: hasPubData,
        totalPercentage: pubTotal,
        balanced100: pubBalanced,
        collaboratorCount: splitRows.length,
        disputed: publishingDisputed,
        executed: splitsExecuted,
        legalVerifiedByKeedoHub: false,
        collaboratorsRedacted: !includeCollab,
        ...(includeCollab && hasPubData
          ? {
              collaborators: splitRows.map((r) => ({
                name: String(r?.name || "Unnamed contributor"),
                role: String(r?.role || "Contributor"),
                percentage: Number(r?.publishingPercentage || 0),
                ipiNumber: r?.ipiNumber ? String(r.ipiNumber) : undefined,
                proAffiliation: r?.proAffiliation ? String(r.proAffiliation) : undefined,
              })),
            }
          : {}),
        status: pubStatus,
        disclosure: pubDisclosure,
      },
      separationNotice:
        "Master recording rights (sound recording payouts) and composition/publishing rights (songwriter & publisher royalties) are independent legal copyrights evaluated separately.",
    },
    checks,
    honestDisclosures: [
      "KeedoHub is performing preflight preparation only—no music files, artwork, or identifiers have been transmitted to DSPs or distributors.",
      "100% split totals validate arithmetic balance inside your workspace only and do not verify legal chain-of-title or register works with PROs/CMOs.",
      "ISRC and UPC codes are never auto-generated or invented; confirm distributor assignment or enter pre-registered identifiers.",
    ],
  };
}
