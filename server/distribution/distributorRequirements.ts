export interface ArtworkSpecRule {
  allowedFormats: Array<"JPEG" | "PNG">;
  minWidthPx: number;
  minHeightPx: number;
  recommendedSizePx: number;
  requireSquare: boolean;
  requiredColorProfile: "sRGB";
  disallowedFormats: string[];
  notes: string[];
}

export interface AudioSpecRule {
  requiredFormats: Array<"WAV" | "FLAC">;
  minSampleRateHz: number;
  acceptedBitDepths: number[];
  requireStereoOrMonoCheck: boolean;
  rejectLossyForDelivery: boolean;
  notes: string[];
}

export interface MetadataAndRightsRule {
  requireExplicitFlag: boolean;
  requireLanguage: boolean;
  requireIsrcPerTrack: boolean;
  canAssignIsrcIfMissing: boolean;
  requireUpc: boolean;
  canAssignUpcIfMissing: boolean;
  minimumReleaseLeadDays: number;
  notes: string[];
}

export interface DistributorRequirementProfile {
  id: string;
  name: string;
  category: "universal_baseline" | "aggregator_template" | "channel_specific";
  liveSubmissionSupported: false;
  configuredInKeedoHub: boolean;
  summary: string;
  artwork: ArtworkSpecRule;
  audio: AudioSpecRule;
  metadataAndRights: MetadataAndRightsRule;
  disclosures: string[];
}

const DISTRIBUTOR_PROFILES: DistributorRequirementProfile[] = [
  {
    id: "universal_ddex_baseline",
    name: "DDEX Baseline (DSP Common Minimums)",
    category: "universal_baseline",
    liveSubmissionSupported: false,
    configuredInKeedoHub: false,
    summary:
      "Conservative technical baseline shared across major accredited DSPs (Spotify, Apple Music, YouTube Music, Deezer, Tidal, Boomplay).",
    artwork: {
      allowedFormats: ["JPEG", "PNG"],
      minWidthPx: 3000,
      minHeightPx: 3000,
      recommendedSizePx: 3000,
      requireSquare: true,
      requiredColorProfile: "sRGB",
      disallowedFormats: ["WEBP", "GIF", "SVG"],
      notes: [
        "Most distributors reject WebP or CMYK artwork even when images render normally in browsers.",
        "Store guidelines forbid pricing badges, website URLs, QR codes, and 'Out Now' overlays.",
      ],
    },
    audio: {
      requiredFormats: ["WAV", "FLAC"],
      minSampleRateHz: 44100,
      acceptedBitDepths: [16, 24],
      requireStereoOrMonoCheck: true,
      rejectLossyForDelivery: true,
      notes: [
        "MP3, M4A, and AAC files are usable for KeedoHub private listening but must be replaced with lossless PCM WAV or FLAC masters before store delivery.",
        "Stereo 44.1 kHz / 16-bit or 24-bit WAV is universally accepted.",
      ],
    },
    metadataAndRights: {
      requireExplicitFlag: true,
      requireLanguage: true,
      requireIsrcPerTrack: true,
      canAssignIsrcIfMissing: true,
      requireUpc: true,
      canAssignUpcIfMissing: true,
      minimumReleaseLeadDays: 14,
      notes: [
        "Submit at least 14–21 days ahead of release date to qualify for DSP editorial pitch windows.",
        "Many accredited distributors assign free ISRC and UPC codes upon ingestion if you do not bring your own.",
      ],
    },
    disclosures: [
      "KeedoHub is evaluating future accredited DDEX partner integration; no external submission is active.",
      "Passing baseline checks does not substitute for a distributor's manual QC review or legal rights verification.",
    ],
  },
  {
    id: "strict_aggregator_standard",
    name: "Strict Lossless + Artist-Owned Codes Profile",
    category: "aggregator_template",
    liveSubmissionSupported: false,
    configuredInKeedoHub: false,
    summary:
      "Preparation profile for catalogs bringing existing ISRC/UPC codes, 24-bit/44.1kHz+ WAV or FLAC masters, and finalized split sheets.",
    artwork: {
      allowedFormats: ["JPEG", "PNG"],
      minWidthPx: 3000,
      minHeightPx: 3000,
      recommendedSizePx: 3000,
      requireSquare: true,
      requiredColorProfile: "sRGB",
      disallowedFormats: ["WEBP", "GIF", "SVG"],
      notes: [
        "Strict sRGB IEC61966-2.1 color space verification recommended for print/digital parity.",
      ],
    },
    audio: {
      requiredFormats: ["WAV", "FLAC"],
      minSampleRateHz: 44100,
      acceptedBitDepths: [16, 24],
      requireStereoOrMonoCheck: true,
      rejectLossyForDelivery: true,
      notes: [
        "Lossless WAV/FLAC >= 44.1 kHz, 16-bit or 24-bit PCM integer only (avoid 32-bit float exports).",
      ],
    },
    metadataAndRights: {
      requireExplicitFlag: true,
      requireLanguage: true,
      requireIsrcPerTrack: true,
      canAssignIsrcIfMissing: false,
      requireUpc: true,
      canAssignUpcIfMissing: false,
      minimumReleaseLeadDays: 21,
      notes: [
        "Requires verified or artist-supplied ISRC per track and release UPC/EAN plus documented master/publishing split records.",
      ],
    },
    disclosures: [
      "Use this profile when transferring an existing catalog or preserving custom label ISRC/UPC identifiers.",
    ],
  },
];

export function listDistributorRequirementProfiles(): DistributorRequirementProfile[] {
  return DISTRIBUTOR_PROFILES.map((profile) => ({
    ...profile,
    artwork: { ...profile.artwork, notes: [...profile.artwork.notes] },
    audio: { ...profile.audio, notes: [...profile.audio.notes] },
    metadataAndRights: { ...profile.metadataAndRights, notes: [...profile.metadataAndRights.notes] },
    disclosures: [...profile.disclosures],
  }));
}

export function resolveDistributorRequirementProfile(
  profileId?: string
): DistributorRequirementProfile {
  const clean = String(profileId || "").trim().toLowerCase();
  const match = DISTRIBUTOR_PROFILES.find((p) => p.id === clean);
  return match || DISTRIBUTOR_PROFILES[0];
}
