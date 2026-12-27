import crypto from "crypto";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance";

export type MotionFormatId =
  | "animated_artist_poster"
  | "release_motion_poster"
  | "music_visualizer"
  | "lyric_video"
  | "promotional_clip"
  | "artist_introduction"
  | "event_performance_visual"
  | "social_motion_asset";

export type MotionOutputStage =
  | "static_design"
  | "motion_concept"
  | "rendered_preview"
  | "completed_video";

export interface MotionFormatDefinition {
  id: MotionFormatId;
  label: string;
  description: string;
  defaultDurationSec: number;
  recommendedAspectRatios: Array<"9:16" | "1:1" | "4:5" | "16:9">;
  requiresAudio: boolean;
  requiresLyrics: boolean;
}

export const MOTION_BRAIN_FORMATS: readonly MotionFormatDefinition[] = [
  {
    id: "animated_artist_poster",
    label: "Animated Artist Poster",
    description: "Subtle kinetic typography and atmospheric motion grounded in approved Artist Identity.",
    defaultDurationSec: 8,
    recommendedAspectRatios: ["4:5", "9:16", "1:1"],
    requiresAudio: false,
    requiresLyrics: false,
  },
  {
    id: "release_motion_poster",
    label: "Release Motion Poster",
    description: "Looping artwork animation built for single/EP announcements and DSP vertical placements.",
    defaultDurationSec: 8,
    recommendedAspectRatios: ["9:16", "1:1", "4:5"],
    requiresAudio: true,
    requiresLyrics: false,
  },
  {
    id: "music_visualizer",
    label: "Music Visualizer",
    description: "Audio-reactive loop framing artwork, palette tokens, and track cadence.",
    defaultDurationSec: 15,
    recommendedAspectRatios: ["16:9", "9:16", "1:1"],
    requiresAudio: true,
    requiresLyrics: false,
  },
  {
    id: "lyric_video",
    label: "Lyric Video",
    description: "Sequenced typographic video preserving artist-supplied lyrics verbatim.",
    defaultDurationSec: 30,
    recommendedAspectRatios: ["16:9", "9:16", "1:1"],
    requiresAudio: true,
    requiresLyrics: true,
  },
  {
    id: "promotional_clip",
    label: "Promotional Clip",
    description: "Short cut-down teaser highlighting a hook, release date, or show callout.",
    defaultDurationSec: 15,
    recommendedAspectRatios: ["9:16", "4:5"],
    requiresAudio: true,
    requiresLyrics: false,
  },
  {
    id: "artist_introduction",
    label: "Artist Introduction",
    description: "Evergreen profile reel introducing the artist's sound, story, and visual signature.",
    defaultDurationSec: 15,
    recommendedAspectRatios: ["9:16", "4:5"],
    requiresAudio: false,
    requiresLyrics: false,
  },
  {
    id: "event_performance_visual",
    label: "Event & Performance Visual",
    description: "Stage backdrop loops or show announcement motion cards.",
    defaultDurationSec: 12,
    recommendedAspectRatios: ["16:9", "9:16", "4:5"],
    requiresAudio: false,
    requiresLyrics: false,
  },
  {
    id: "social_motion_asset",
    label: "Social Motion Asset",
    description: "Vertical or feed-ready animated frame packaged for manual posting.",
    defaultDurationSec: 10,
    recommendedAspectRatios: ["9:16", "4:5", "1:1"],
    requiresAudio: false,
    requiresLyrics: false,
  },
] as const;

export const MOTION_OUTPUT_STAGES: readonly {
  id: MotionOutputStage;
  label: string;
  description: string;
}[] = [
  {
    id: "static_design",
    label: "Static Design",
    description: "Approved still frame or artwork composition before animation begins.",
  },
  {
    id: "motion_concept",
    label: "Motion Concept",
    description: "Structured storyboard, pacing cues, and identity-aligned direction brief (no video rendered yet).",
  },
  {
    id: "rendered_preview",
    label: "Rendered Preview",
    description: "Draft motion proof awaiting artist review and approval.",
  },
  {
    id: "completed_video",
    label: "Completed Video",
    description: "Approved final motion deliverable stored in the Library.",
  },
] as const;

export const VALID_MOTION_FORMAT_IDS = new Set<MotionFormatId>(
  MOTION_BRAIN_FORMATS.map((f) => f.id)
);

export type LyricCapabilityId =
  | "format_cleanup"
  | "visual_concepts"
  | "quote_graphics"
  | "lyric_posters"
  | "animated_lyric_video"
  | "lyric_to_motion"
  | "official_lyric_document";

export const LYRICS_BRAIN_CAPABILITIES: readonly {
  id: LyricCapabilityId;
  label: string;
  description: string;
  connectsToMotionBrain: boolean;
}[] = [
  {
    id: "format_cleanup",
    label: "Lyric Formatting & Cleanup",
    description: "Structures artist-supplied lyrics into clean stanzas without changing a single word.",
    connectsToMotionBrain: false,
  },
  {
    id: "visual_concepts",
    label: "Lyric Visual Concepts",
    description: "Pairs artist-supplied lines with approved Artist Visual Identity direction cues.",
    connectsToMotionBrain: false,
  },
  {
    id: "quote_graphics",
    label: "Quote Graphics",
    description: "Selects verbatim artist lines framed for editorial static quote cards.",
    connectsToMotionBrain: false,
  },
  {
    id: "lyric_posters",
    label: "Lyric Posters",
    description: "Composes full-stanza poster layout specifications honoring artist typography.",
    connectsToMotionBrain: false,
  },
  {
    id: "animated_lyric_video",
    label: "Animated Lyric Video",
    description: "Generates a paced Motion Brain storyboard using verbatim artist lines.",
    connectsToMotionBrain: true,
  },
  {
    id: "lyric_to_motion",
    label: "Lyric-to-Motion Workflow",
    description: "Bridges approved lyric lines directly into the shared Motion Brain engine.",
    connectsToMotionBrain: true,
  },
  {
    id: "official_lyric_document",
    label: "Official Lyric Document",
    description: "Formats rights-confirmed verbatim lyrics for press kits and approved records.",
    connectsToMotionBrain: false,
  },
] as const;

export interface MotionIdentitySnapshot {
  identityStatus: "approved" | "pending_or_unapproved";
  directionName: string;
  palette: string[];
  typography: string;
  motionCharacter: string;
  energyPace: string;
  transitionStyle: string;
}

export function resolveArtistMotionIdentity(dna: any): MotionIdentitySnapshot {
  const approved = getApprovedCreativeIdentity(dna);
  if (!approved) {
    return {
      identityStatus: "pending_or_unapproved",
      directionName: "KeedoHub Baseline (Awaiting Approved Identity)",
      palette: ["#080808", "#141414", "#F5F2EB", "#FF1E1E"],
      typography: "Editorial Sans + Monospace Metadata",
      motionCharacter: "Calm editorial drift — subtle easing, no erratic cuts",
      energyPace: "Measured",
      transitionStyle: "Clean opacity cross-fade & micro vertical lift",
    };
  }
  const paletteObj = approved.colorPalette || {};
  const palette = [
    paletteObj.background || paletteObj.canvas,
    paletteObj.primary,
    paletteObj.secondary,
    paletteObj.accent,
  ].filter((c): c is string => typeof c === "string" && /^#[0-9a-fA-F]{3,6}$/.test(c));

  const mi = (approved as any).motionIdentity || {};
  return {
    identityStatus: "approved",
    directionName: approved.directionName || "Approved Visual Direction",
    palette: palette.length > 0 ? palette : ["#080808", "#F5F2EB", "#FF1E1E"],
    typography:
      approved.typographyDirection?.pairingName ||
      approved.typographyDirection?.displayFont ||
      "Approved Typography Pairing",
    motionCharacter: mi.character || mi.feel || approved.visualMood || "Restrained editorial motion",
    energyPace: mi.pace || mi.tempo || "Measured",
    transitionStyle: mi.transitionStyle || mi.motionLanguage || "Smooth cross-fade & subtle kinetic type",
  };
}

export interface MotionSceneCue {
  index: number;
  startSec: number;
  endSec: number;
  visualDirection: string;
  onScreenText?: string;
  motionTreatment: string;
}

export interface MotionBrainBrief {
  id: string;
  formatId: MotionFormatId;
  formatLabel: string;
  outputStage: "motion_concept";
  title: string;
  artistName: string;
  aspectRatio: "9:16" | "1:1" | "4:5" | "16:9";
  durationSec: number;
  sourceLyricBriefId?: string | null;
  releaseId?: string | null;
  identity: MotionIdentitySnapshot;
  scenes: MotionSceneCue[];
  requiresAudio: boolean;
  requiresLyrics: boolean;
  notes: string;
  autoPublishSupported: false;
  approvalRequired: true;
  createdAt: string;
}

export function buildMotionBrainConcept(input: {
  artistName: string;
  dna: any;
  formatId: MotionFormatId;
  title: string;
  aspectRatio?: "9:16" | "1:1" | "4:5" | "16:9";
  durationSec?: number;
  notes?: string;
  releaseId?: string | null;
  sourceLyricBriefId?: string | null;
  lyricLines?: string[];
}): MotionBrainBrief {
  const fmt = MOTION_BRAIN_FORMATS.find((f) => f.id === input.formatId) || MOTION_BRAIN_FORMATS[0];
  const aspectRatio =
    input.aspectRatio && fmt.recommendedAspectRatios.includes(input.aspectRatio)
      ? input.aspectRatio
      : fmt.recommendedAspectRatios[0];
  const durationSec = Math.max(
    4,
    Math.min(180, Math.round(Number(input.durationSec) || fmt.defaultDurationSec))
  );
  const identity = resolveArtistMotionIdentity(input.dna);
  const cleanTitle = String(input.title || fmt.label).trim().slice(0, 120);
  const lyricLines = Array.isArray(input.lyricLines)
    ? input.lyricLines.map((l) => String(l)).filter((l) => l.length > 0)
    : [];

  let scenes: MotionSceneCue[];
  if (lyricLines.length > 0) {
    const perLine = Math.max(1.5, Number((durationSec / lyricLines.length).toFixed(2)));
    scenes = lyricLines.slice(0, 24).map((line, idx) => {
      const startSec = Number((idx * perLine).toFixed(2));
      const endSec = Number(Math.min(durationSec, (idx + 1) * perLine).toFixed(2));
      return {
        index: idx + 1,
        startSec,
        endSec,
        visualDirection: `${identity.directionName} — high-contrast editorial frame holding clean safe zones.`,
        onScreenText: line,
        motionTreatment: `${identity.transitionStyle} (${identity.energyPace} pace)`,
      };
    });
  } else {
    const seg = Number((durationSec / 3).toFixed(2));
    scenes = [
      {
        index: 1,
        startSec: 0,
        endSec: seg,
        visualDirection: `Establish ${identity.directionName} palette (${identity.palette.slice(0, 2).join(" / ")}) with restrained focal framing.`,
        onScreenText: input.artistName,
        motionTreatment: identity.transitionStyle,
      },
      {
        index: 2,
        startSec: seg,
        endSec: Number((seg * 2).toFixed(2)),
        visualDirection: `Spotlight "${cleanTitle}" using ${identity.typography} while keeping peripheral safe margins.`,
        onScreenText: cleanTitle,
        motionTreatment: identity.motionCharacter,
      },
      {
        index: 3,
        startSec: Number((seg * 2).toFixed(2)),
        endSec: durationSec,
        visualDirection: "Clean loop resolve / end-card framing with approved mark and listening cue.",
        onScreenText: `${input.artistName} — ${cleanTitle}`,
        motionTreatment: "Gentle hold & seamless loop fade",
      },
    ];
  }

  return {
    id: `mbrain_${crypto.randomBytes(6).toString("hex")}`,
    formatId: fmt.id,
    formatLabel: fmt.label,
    outputStage: "motion_concept",
    title: cleanTitle,
    artistName: String(input.artistName || "Artist").trim(),
    aspectRatio,
    durationSec,
    sourceLyricBriefId: input.sourceLyricBriefId || null,
    releaseId: input.releaseId || null,
    identity,
    scenes,
    requiresAudio: fmt.requiresAudio,
    requiresLyrics: fmt.requiresLyrics,
    notes: String(input.notes || "").trim().slice(0, 1200),
    autoPublishSupported: false,
    approvalRequired: true,
    createdAt: new Date().toISOString(),
  };
}

export interface LyricsBrainPackage {
  id: string;
  title: string;
  artistName: string;
  capability: LyricCapabilityId;
  preservedVerbatim: true;
  rightsConfirmed: boolean;
  publishedToPublic: false;
  approvalRequired: true;
  rawLyrics: string;
  stanzas: string[];
  lineCount: number;
  wordCount: number;
  quoteCandidates: string[];
  posterLayoutSpec: {
    typography: string;
    palette: string[];
    directionName: string;
    safeZoneNote: string;
  };
  linkedMotionBrief: MotionBrainBrief | null;
  createdAt: string;
}

/**
 * Formats and packages artist-supplied lyrics without inventing or altering wording.
 * Strictly preserves exact text character-for-character inside `rawLyrics` and line tokens.
 */
export function buildLyricsBrainPackage(input: {
  artistName: string;
  dna: any;
  title: string;
  rawLyrics: string;
  capability: LyricCapabilityId;
  rightsConfirmed: boolean;
  aspectRatio?: "9:16" | "1:1" | "4:5" | "16:9";
  durationSec?: number;
  releaseId?: string | null;
}): { ok: true; data: LyricsBrainPackage } | { ok: false; error: string } {
  if (typeof input.rawLyrics !== "string" || input.rawLyrics.trim().length === 0) {
    return {
      ok: false,
      error: "Artist-supplied lyrics are required. Lyrics Brain never invents lyrics.",
    };
  }
  if (input.rawLyrics.length > 20000) {
    return {
      ok: false,
      error: "Lyrics exceed the 20,000 character limit.",
    };
  }
  if (!input.rightsConfirmed) {
    return {
      ok: false,
      error: "Confirm you hold rights/permission to use these lyrics before packaging.",
    };
  }

  // Normalize CRLF -> LF only for stanza splitting; rawLyrics stays exact verbatim
  const normalized = input.rawLyrics.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const stanzas = normalized
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  const nonEmptyLines = normalized
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const wordCount = nonEmptyLines.join(" ").split(/\s+/).filter(Boolean).length;

  // Pick verbatim quote candidates (no rewriting, no invented words)
  const quoteCandidates = nonEmptyLines
    .filter((l) => l.length >= 12 && l.length <= 96 && !/^\[.*\]$/.test(l))
    .slice(0, 4);

  const identity = resolveArtistMotionIdentity(input.dna);
  const id = `lbrain_${crypto.randomBytes(6).toString("hex")}`;
  const cleanTitle = String(input.title || "Untitled Lyric Package").trim().slice(0, 120);

  const connectsToMotion =
    input.capability === "animated_lyric_video" || input.capability === "lyric_to_motion";
  const linkedMotionBrief = connectsToMotion
    ? buildMotionBrainConcept({
        artistName: input.artistName,
        dna: input.dna,
        formatId: "lyric_video",
        title: `${cleanTitle} — Lyric Video`,
        aspectRatio: input.aspectRatio || "9:16",
        durationSec: input.durationSec || Math.max(12, Math.min(90, nonEmptyLines.length * 3)),
        notes: "Connected directly from Lyrics Brain verbatim lines.",
        releaseId: input.releaseId || null,
        sourceLyricBriefId: id,
        lyricLines: nonEmptyLines.filter((l) => !/^\[.*\]$/.test(l)).slice(0, 24),
      })
    : null;

  return {
    ok: true,
    data: {
      id,
      title: cleanTitle,
      artistName: String(input.artistName || "Artist").trim(),
      capability: input.capability,
      preservedVerbatim: true,
      rightsConfirmed: true,
      publishedToPublic: false,
      approvalRequired: true,
      rawLyrics: input.rawLyrics,
      stanzas,
      lineCount: nonEmptyLines.length,
      wordCount,
      quoteCandidates,
      posterLayoutSpec: {
        typography: identity.typography,
        palette: identity.palette,
        directionName: identity.directionName,
        safeZoneNote: "Maintain 10–14% perimeter margins for social UI overlays and print bleed.",
      },
      linkedMotionBrief,
      createdAt: new Date().toISOString(),
    },
  };
}
