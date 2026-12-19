import crypto from "crypto";
import fs from "fs";
import { execFile, spawnSync } from "child_process";
import { promisify } from "util";
import zlib from "zlib";
import {
  ArtistDNARecord,
  AssetRecord,
  BrainExecutionMode,
  BrainExecutionRunRecord,
  ContentPlatform,
  db,
  ReleaseRecord,
} from "../db.js";
import { MemoryRetrievalService } from "../ai/memoryRetrievalService.js";
import { generateGeminiContent, getGeminiTextModel, isGeminiConfigured } from "../ai/geminiClient.js";
import {
  inspectCoverImageBuffer,
  resolveStoredCoverPath,
  storeCoverImageBuffer,
} from "../audio/imageInspector.js";
import {
  resolvePrivateArtworkPath,
} from "../audio/artworkStudioStorage.js";
import { renderVideoDeliverableMp4, isFfmpegAvailable } from "../audio/videoRenderer.js";
import { resolveConfinedAudioPath } from "../audio/audioStorage.js";
import { addDaysToIsoDate } from "./artistReleaseOS.js";
import { evaluateBriefDirection } from "../ai/creativeIntelligenceService.js";
import {
  buildRolloutSchedule,
  formatPlatformCaptionPack,
  resolveCanonicalReleaseLinks,
} from "../../src/utils/releaseOperations";
import {
  CAMPAIGN_STAGE_META,
  CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
  CAMPAIGN_TEMPLATES,
  CampaignDeliverableTemplate,
  CampaignDeliveryNature,
  CampaignPlatformVariantSpec,
  CampaignStage,
  PROMO_PACK_DETAILS_FIELD_LABELS,
  PROMO_PACK_LIBRARY_VERSION,
  PROMO_PACK_TEMPLATES,
  PromoPackDetails,
  PromoPackPostKey,
  PromoPackPostTemplate,
  getCampaignTemplateByKey,
  getPromoPackTemplateByKey,
} from "./campaignTemplates.js";
import {
  buildStoredZipArchive,
  renderPromoPackContactSheetPng,
  renderPromoPackContactSheetPngAsync,
  renderPromoPackPosterPng,
  renderPromoPackPosterPngAsync,
} from "./promoPackRenderer.js";
import {
  ArtistStyleSignature,
  StyleTypographyMood,
  deriveArtistStyleSignature,
} from "./artistStyleEngine.js";
import { promoteCampaignMediaRetention } from "../storage/campaignObjectStorage.js";

const execFileAsync = promisify(execFile);

export type CampaignDeliverableApprovalStatus =
  | "pending_approval"
  | "approved"
  | "adjustment_requested";

export type ArtistCampaignTaskStatus = "not_started" | "in_progress" | "posted";

export type ReleaseCampaignPackageStatus =
  | "assembling"
  | "pending_founder_review"
  | "changes_requested"
  | "approved_ready_to_deliver"
  | "delivered"
  | "failed";

export interface CampaignDeliverableQcCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface CampaignDeliverableRecord {
  key: string;
  templateId: string;
  templateVersion: string;
  title: string;
  stage: CampaignStage;
  stageLabel: string;
  dayOffset: number;
  offsetLabel: string;
  scheduledDate: string;
  suggestedTimeLocal?: string;
  suggestedWindowLabel?: string;
  timezone?: string;
  category: string;
  deliverableKind: CampaignDeliverableTemplate["deliverableKind"];
  purpose: string;
  executionMode: BrainExecutionMode;
  deliveryNature: CampaignDeliveryNature;
  provenanceLabel: string;
  compositionFamilyId: string;
  primaryDimensions: CampaignDeliverableTemplate["primaryDimensions"];
  platformVariants: CampaignPlatformVariantSpec[];
  headline: string;
  subline: string;
  caption: string;
  platformCaptions?: Record<string, string>;
  hashtags: string[];
  cta: string;
  smartLinkUrl: string;
  visualPreviewUrl: string;
  visualPreviewWidth: number;
  visualPreviewHeight: number;
  visualPreviewSha256: string;
  visualPreviewSizeBytes?: number;
  storyboard?: {
    durationSeconds: number;
    hookWindow: string;
    shots: Array<{ timecode: string; visualAction: string; textOverlay: string; audioCue: string }>;
  };
  carouselSlide?: {
    slideIndex: number;
    totalSlides: number;
    slideRole: "hook" | "narrative" | "payoff";
    chapterTitle?: string;
  };
  videoStatus?: "rendered_mp4" | "storyboard_only";
  videoHasAudio?: boolean;
  videoPreviewUrl?: string;
  exportFormats: Array<"png" | "txt" | "json" | "mp4">;
  qcPassed: boolean;
  qcChecks: CampaignDeliverableQcCheck[];
  approvalStatus: CampaignDeliverableApprovalStatus;
  versionNumber: number;
  reviewedAt?: string;
  reviewedByName?: string;
  adjustmentReason?: string;
  internalFounderNote?: string;
  internalQcNotes?: string[];
  internalPrompt?: string;
  generationModel?: string;
  founderActorId?: string;
  aiMetadata?: {
    aiAssisted: boolean;
    fallbackUsed: boolean;
    note?: string;
  };
  deliveredAssetId?: string;
  deliveredContentItemId?: string;
  artistStatus: ArtistCampaignTaskStatus;
  artistNote?: string;
  artistUpdatedAt?: string;
}

export interface PromoPackPostRecord {
  index: number;
  id: string;
  key: PromoPackPostKey;
  title: string;
  creativePurpose: string;
  compositionFamilyId: string;
  compositionDirection: string;
  artDirectionNotes: string[];
  width: 1080;
  height: 1080;
  aspectRatio: "1:1";
  visualPreviewUrl: string;
  visualPreviewSha256: string;
  visualPreviewSizeBytes: number;
  rendererUsed: "imagemagick_native" | "node_png_fallback";
  usedCoverArt: boolean;
  usedArtistPhoto: boolean;
  hasPlaceholders: boolean;
  missingPlaceholders: string[];
  approvalStatus: CampaignDeliverableApprovalStatus;
  versionNumber: number;
  reviewedAt?: string;
  reviewedByName?: string;
  founderActorId?: string;
  adjustmentReason?: string;
  internalFounderNote?: string;
  internalQcNotes?: string[];
  deliveredAssetId?: string;
  updatedAt: string;
}

export interface ReleasePromoPackRecord {
  enabled: boolean;
  libraryVersion: string;
  status: "pending_founder_review" | "changes_requested" | "approved" | "delivered";
  contactSheetUrl: string;
  contactSheetSha256: string;
  contactSheetSizeBytes: number;
  promoDetails: PromoPackDetails;
  missingFields: Array<{ key: keyof PromoPackDetails; label: string; placeholderToken: string }>;
  honestNotices: string[];
  usedCoverArt: boolean;
  usedArtistPhoto: boolean;
  posts: PromoPackPostRecord[];
  qcSummary: {
    totalPosts: number;
    approvedCount: number;
    pendingApprovalCount: number;
    adjustmentRequestedCount: number;
    postsWithPlaceholdersCount: number;
  };
  promoPackAssetIds?: string[];
  updatedAt: string;
}

export interface ReleaseCampaignPackageRecord {
  id: string;
  releaseId: string;
  workspaceId: string;
  releaseTitle: string;
  artistName: string;
  releaseDate: string;
  templateLibraryVersion: string;
  status: ReleaseCampaignPackageStatus;
  executionRunId: string;
  campaignSpanDays: number;
  earliestScheduledDate: string;
  latestScheduledDate: string;
  coverAnchored: boolean;
  dnaCompletenessScore: number;
  missingDnaFields: string[];
  honestReadinessNotes: string[];
  contextBrief: {
    summary: string;
    sonicDirection: string;
    visualPalette: string[];
    compositionDirection: string;
    memorySignalsUsed: string[];
    styleArchetypeId?: string;
    styleArchetypeName?: string;
    styleSeedTag?: string;
    styleMotif?: string;
    styleSignature?: ArtistStyleSignature;
  };
  stageBreakdown: Array<{
    stage: CampaignStage;
    label: string;
    windowLabel: string;
    summary: string;
    totalCount: number;
    approvedCount: number;
    postedCount: number;
  }>;
  deliverables: CampaignDeliverableRecord[];
  promoPack?: ReleasePromoPackRecord;
  qcSummary: {
    totalDeliverables: number;
    qcPassedCount: number;
    approvedCount: number;
    pendingApprovalCount: number;
    adjustmentRequestedCount: number;
  };
  aiProvenance: {
    aiConfigured: boolean;
    aiUsed: boolean;
    fallbackUsed: boolean;
    modelUsed?: string;
    summary: string;
  };
  requestedAt: string;
  requestedByUserId?: string;
  requestedByName?: string;
  approvedAt?: string;
  approvedByName?: string;
  deliveredAt?: string;
  deliveredByName?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

function escapeMagickText(raw: string): string {
  return String(raw || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .replace(/^@/, "\\@")
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "%%");
}

function cleanGraphicText(raw: string, maxLen: number): string {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function normalizeHexColor(candidate: unknown, fallback: string): string {
  if (typeof candidate !== "string") return fallback;
  const trimmed = candidate.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return (
      "#" +
      trimmed[1] +
      trimmed[1] +
      trimmed[2] +
      trimmed[2] +
      trimmed[3] +
      trimmed[3]
    );
  }
  return fallback;
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = cleanGraphicText(text, maxCharsPerLine * maxLines + 30).split(" ").filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines) {
        current = "";
        break;
      }
      current =
        word.length > maxCharsPerLine
          ? word.slice(0, Math.max(4, maxCharsPerLine - 1)) + "…"
          : word;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

function inspectLocalRasterImage(fullPath: string | null): string | null {
  if (!fullPath || !fs.existsSync(fullPath)) return null;
  try {
    const buf = fs.readFileSync(fullPath);
    const inspected = inspectCoverImageBuffer(buf);
    if (!inspected.ok || !inspected.format) return null;
    return fullPath;
  } catch {
    return null;
  }
}

function resolveVerifiedCoverPath(coverUrl?: string | null): string | null {
  if (!coverUrl || typeof coverUrl !== "string") return null;
  const trimmed = coverUrl.trim();
  if (!trimmed.startsWith("/uploads/covers/")) return null;
  const fileName = trimmed.slice("/uploads/covers/".length);
  return inspectLocalRasterImage(resolveStoredCoverPath(fileName));
}

function resolveVerifiedArtistPhotoPath(
  workspaceId: string,
  artistDNA: (ArtistDNARecord & Record<string, any>) | null,
  release: ReleaseRecord
): string | null {
  const candidateUrls: string[] = [];
  if (typeof artistDNA?.pressPhotoUrl === "string") candidateUrls.push(artistDNA.pressPhotoUrl);
  if (typeof artistDNA?.portraitUrl === "string") candidateUrls.push(artistDNA.portraitUrl);
  if (typeof artistDNA?.avatarUrl === "string") candidateUrls.push(artistDNA.avatarUrl);
  if (typeof (artistDNA?.preferences as any)?.pressPhotoUrl === "string") {
    candidateUrls.push((artistDNA?.preferences as any).pressPhotoUrl);
  }
  if (typeof (artistDNA?.preferences as any)?.portraitUrl === "string") {
    candidateUrls.push((artistDNA?.preferences as any).portraitUrl);
  }
  const ws = db.getWorkspaceById(workspaceId);
  if (typeof ws?.avatarUrl === "string") candidateUrls.push(ws.avatarUrl);
  const assets = db.getAssets(workspaceId);
  for (const a of assets) {
    if (
      (a.category === "image" || a.category === "artwork" || a.tags?.includes("press-photo")) &&
      a.url?.startsWith("/uploads/covers/") &&
      a.url !== release.coverUrl
    ) {
      candidateUrls.push(a.url);
    }
  }
  for (const u of candidateUrls) {
    const resolved = resolveVerifiedCoverPath(u);
    if (resolved) return resolved;
  }

  // Fallback to approved Artist Artwork Studio portrait/artist_visual revision stored on disk
  try {
    const artworkProjects = db
      .getArtistArtworkProjects(workspaceId)
      .filter((p) => p.status !== "archived");
    for (const proj of artworkProjects) {
      const revs = Array.isArray(proj.revisions) ? proj.revisions : [];
      const picked =
        revs.find((r) => r.id === proj.approvedRevisionId && r.moderationStatus !== "flagged") ||
        revs.find((r) => r.id === proj.activeRevisionId && r.moderationStatus !== "flagged") ||
        revs.find((r) => r.moderationStatus === "approved");
      if (picked?.storageKey) {
        const privPath = inspectLocalRasterImage(resolvePrivateArtworkPath(picked.storageKey));
        if (privPath) return privPath;
      }
    }
  } catch {
    /* ignore lookup error */
  }
  return null;
}

/**
 * Pure-Node minimal RGBA PNG generator (CRC32 + zlib) as guaranteed fallback
 * ONLY when system ImageMagick `convert` binary is unavailable in minimal sandboxes.
 */
function buildMinimalSolidPng(width: number, height: number, hexBg: string, hexAccent: string): Buffer {
  const w = Math.max(64, Math.min(1280, Math.round(width)));
  const h = Math.max(64, Math.min(1920, Math.round(height)));

  const parseRgb = (hex: string): [number, number, number] => {
    const clean = normalizeHexColor(hex, "#111114").slice(1);
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  };
  const [br, bg, bb] = parseRgb(hexBg);
  const [ar, ag, ab] = parseRgb(hexAccent);

  const rowStride = w * 4 + 1;
  const raw = Buffer.alloc(rowStride * h);
  const barTop = Math.floor(h * 0.44);
  const barBottom = Math.floor(h * 0.47);
  for (let y = 0; y < h; y++) {
    const rowStart = y * rowStride;
    raw[rowStart] = 0; // filter type None
    const isAccent = (y >= barTop && y <= barBottom) || y < 12 || y > h - 12;
    const [r, g, b] = isAccent ? [ar, ag, ab] : [br, bg, bb];
    for (let x = 0; x < w; x++) {
      const idx = rowStart + 1 + x * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };

  const makeChunk = (type: string, data: Buffer): Buffer => {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 1 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function hexLuminance(hex: string): number {
  const c = String(hex || "").replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(c)) return 0.2;
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

type ArtboardRenderInput = {
  width: number;
  height: number;
  deliverableKey: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  stageLabel: string;
  offsetLabel: string;
  releaseTitle: string;
  artistName: string;
  headline: string;
  subline: string;
  releaseDate: string;
  genre: string;
  compositionFamilyId: string;
  versionNumber: number;
  deliveryNature: CampaignDeliveryNature;
  coverPath?: string | null;
  styleSignature?: ArtistStyleSignature;
};

function buildArtboardMagickArgs(input: ArtboardRenderInput): {
  args: string[];
  w: number;
  h: number;
  primary: string;
  accent: string;
} {
  const w = Math.max(240, Math.min(2000, Math.round(input.width)));
  const h = Math.max(240, Math.min(2400, Math.round(input.height)));
  const sig = input.styleSignature;
  const isLight = sig?.themeMode === "light";
  const primary = normalizeHexColor(input.primaryColor, isLight ? "#FAF8F5" : "#18181B");
  const secondary = normalizeHexColor(input.secondaryColor, isLight ? "#EDE8DF" : "#27272A");
  const accent = normalizeHexColor(input.accentColor, "#FF1E1E");
  const inkPrimary = sig?.inkPrimary || (isLight ? "#111318" : "#FFFFFF");
  const inkSecondary = sig?.inkSecondary || (isLight ? "#374151" : "#D4D4D8");
  const inkMuted = sig?.inkMuted || (isLight ? "#6B7280" : "#A1A1AA");
  const hairline = sig?.hairlineStroke || (isLight ? "rgba(17,19,24,0.16)" : "rgba(255,255,255,0.16)");
  const motifFillSoft = isLight ? "rgba(17,19,24,0.045)" : "rgba(255,255,255,0.045)";
  const motifStrokeSoft = isLight ? "rgba(17,19,24,0.09)" : "rgba(255,255,255,0.08)";
  const bottomScrim = isLight ? "rgba(250,248,245,0.62)" : "rgba(9,9,11,0.34)";
  const pillInk = hexLuminance(accent) > 0.56 ? "#111318" : "#FFFFFF";
  const displayFont = sig?.displayFont || "Liberation-Sans-Narrow-Bold";
  const bodyFont = sig?.bodyFont || "Liberation-Sans-Narrow";
  const monoFont = sig?.monoFont || "JetBrains-Mono-Bold";

  const isLandscape = w > h * 1.15;
  const isTall = h >= w * 1.5;
  const minDim = Math.min(w, h);
  const padX = Math.round(w * 0.085);
  const topInset = isTall ? Math.round(h * 0.085) : Math.round(h * 0.075);
  const bottomInset = isTall ? Math.round(h * 0.1) : Math.round(h * 0.075);

  const natureTag =
    input.deliveryNature === "storyboard_and_visual_frame"
      ? "STORYBOARD & VISUAL FRAME"
      : input.deliveryNature === "editorial_copy_pack"
      ? "EDITORIAL & PITCH DOSSIER"
      : "CAMPAIGN MASTER ARTBOARD";

  const rawOffsetUpper = cleanGraphicText(input.offsetLabel, 16).toUpperCase();
  const rawStageUpper = cleanGraphicText(input.stageLabel, 22).toUpperCase();
  const pillText =
    rawOffsetUpper === rawStageUpper
      ? `${rawOffsetUpper}  |  LAUNCH DROP`
      : `${rawOffsetUpper}  |  ${rawStageUpper}`;
  const pillFont = Math.max(13, Math.round(minDim * 0.02));
  const pillH = Math.round(pillFont * 2.1);
  const pillW = Math.min(w - padX * 2, Math.max(190, Math.round(pillText.length * pillFont * 0.62 + 36)));

  const accentBarDraw =
    sig?.accentBarSide === "left"
      ? `rectangle 0,0 12,${h}`
      : sig?.accentBarSide === "split"
      ? `rectangle 0,0 ${Math.round(w * 0.5)},10`
      : `rectangle 0,0 ${w},10`;

  const args: string[] = [
    "-size",
    `${w}x${h}`,
    `gradient:${primary}-${secondary}`,
    "-fill",
    bottomScrim,
    "-draw",
    `rectangle 0,${Math.round(h * 0.56)} ${w},${h}`,
    "-fill",
    accent,
    "-draw",
    accentBarDraw,
    "-fill",
    "none",
    "-stroke",
    hairline,
    "-strokewidth",
    "2",
    "-draw",
    `rectangle ${Math.round(padX * 0.65)},${Math.round(topInset * 0.72)} ${
      w - Math.round(padX * 0.65)
    },${h - Math.round(bottomInset * 0.72)}`,
    "-stroke",
    "none",
  ];

  const motif = sig?.motif;
  if (motif === "concentric_rings") {
    const cx = Math.round(w * 0.78);
    const cy = Math.round(h * 0.24);
    args.push(
      "-fill", "none", "-stroke", motifStrokeSoft, "-strokewidth", "2",
      "-draw", `circle ${cx},${cy} ${cx + Math.round(minDim * 0.2)},${cy}`,
      "-draw", `circle ${cx},${cy} ${cx + Math.round(minDim * 0.34)},${cy}`,
      "-stroke", "none"
    );
  } else if (motif === "diagonal_slash") {
    args.push(
      "-fill", motifFillSoft,
      "-draw", `polygon 0,${Math.round(h * 0.2)} ${w},0 ${w},${Math.round(h * 0.22)} 0,${Math.round(h * 0.45)}`
    );
  } else if (motif === "split_monolith") {
    args.push(
      "-fill", motifFillSoft,
      "-draw", `rectangle ${Math.round(w * 0.56)},0 ${w},${h}`
    );
  } else if (motif === "corner_brackets") {
    const x0 = Math.round(padX * 0.4);
    const y0 = Math.round(topInset * 0.45);
    const x1 = w - x0;
    const y1 = h - y0;
    const arm = Math.round(minDim * 0.08);
    args.push(
      "-fill", "none", "-stroke", accent, "-strokewidth", "3",
      "-draw", `line ${x0},${y0} ${x0 + arm},${y0}`,
      "-draw", `line ${x0},${y0} ${x0},${y0 + arm}`,
      "-draw", `line ${x1},${y1} ${x1 - arm},${y1}`,
      "-draw", `line ${x1},${y1} ${x1},${y1 - arm}`,
      "-stroke", "none"
    );
  } else if (motif === "swiss_crossgrid") {
    args.push(
      "-fill", "none", "-stroke", motifStrokeSoft, "-strokewidth", "1.5",
      "-draw", `line ${Math.round(w / 3)},0 ${Math.round(w / 3)},${h}`,
      "-draw", `line ${Math.round((w * 2) / 3)},0 ${Math.round((w * 2) / 3)},${h}`,
      "-draw", `line 0,${Math.round(h / 2)} ${w},${Math.round(h / 2)}`,
      "-stroke", "none"
    );
  }

  if (input.compositionFamilyId === "asymmetric_editorial" && !isLandscape) {
    args.push(
      "-fill",
      motifFillSoft,
      "-draw",
      `rectangle ${Math.round(w * 0.52)},0 ${w},${h}`
    );
  } else if (input.compositionFamilyId === "modular_grid_system") {
    args.push(
      "-fill",
      "none",
      "-stroke",
      motifStrokeSoft,
      "-strokewidth",
      "2",
      "-draw",
      `line ${Math.round(w * 0.5)},${Math.round(topInset * 0.72)} ${Math.round(w * 0.5)},${
        h - Math.round(bottomInset * 0.72)
      }`,
      "-stroke",
      "none"
    );
  }

  const isSpotifyBanner = input.deliverableKey === "streaming_canvas_banners" && isLandscape;
  const isYouTubeThumb = input.deliverableKey === "youtube_visualizer_thumb" && isLandscape;

  let textLeftX = padX;
  let textMaxW = w - padX * 2;
  let textStartY = Math.round(h * 0.52);
  let pillX = padX;
  let pillY = topInset + 10;

  if (isLandscape) {
    const artSize = Math.round(h * 0.54);
    const artX = w - padX - artSize;
    const artY = isYouTubeThumb ? Math.round(h * 0.14) : Math.round((h - artSize) * 0.44);

    if (isSpotifyBanner) {
      pillX = Math.round(w * 0.3);
      textLeftX = Math.round(w * 0.3);
      textMaxW = Math.max(300, artX - textLeftX - 36);
    } else {
      pillX = padX;
      textLeftX = padX;
      textMaxW = Math.max(340, artX - textLeftX - 40);
    }
    pillY = Math.round(h * 0.14);
    textStartY = Math.round(h * 0.34);

    if (input.coverPath) {
      args.push(
        "-fill",
        isLight ? "rgba(17,19,24,0.18)" : "rgba(0,0,0,0.45)",
        "-draw",
        `rectangle ${artX + 10},${artY + 10} ${artX + artSize + 10},${artY + artSize + 10}`,
        "(",
        input.coverPath,
        "-resize",
        `${artSize}x${artSize}^`,
        "-gravity",
        "center",
        "-extent",
        `${artSize}x${artSize}`,
        ")",
        "-gravity",
        "NorthWest",
        "-geometry",
        `+${artX}+${artY}`,
        "-composite",
        "-fill",
        "none",
        "-stroke",
        hairline,
        "-strokewidth",
        "2",
        "-draw",
        `rectangle ${artX},${artY} ${artX + artSize},${artY + artSize}`,
        "-stroke",
        "none"
      );
    } else {
      args.push(
        "-fill",
        motifFillSoft,
        "-stroke",
        accent,
        "-strokewidth",
        "3",
        "-draw",
        `rectangle ${artX},${artY} ${artX + artSize},${artY + artSize}`,
        "-stroke",
        "none"
      );
    }
  } else {
    const artSize = isTall
      ? Math.round(w * 0.56)
      : h === w
      ? Math.round(w * 0.38)
      : Math.round(w * 0.44);
    const artX =
      input.compositionFamilyId === "asymmetric_editorial"
        ? w - padX - artSize
        : Math.round((w - artSize) / 2);
    const artY = isTall ? topInset + pillH + Math.round(h * 0.045) : topInset + pillH + Math.round(h * 0.04);

    if (input.coverPath) {
      args.push(
        "-fill",
        isLight ? "rgba(17,19,24,0.20)" : "rgba(0,0,0,0.48)",
        "-draw",
        `rectangle ${artX + 12},${artY + 12} ${artX + artSize + 12},${artY + artSize + 12}`,
        "(",
        input.coverPath,
        "-resize",
        `${artSize}x${artSize}^`,
        "-gravity",
        "center",
        "-extent",
        `${artSize}x${artSize}`,
        ")",
        "-gravity",
        "NorthWest",
        "-geometry",
        `+${artX}+${artY}`,
        "-composite",
        "-fill",
        "none",
        "-stroke",
        hairline,
        "-strokewidth",
        "2",
        "-draw",
        `rectangle ${artX},${artY} ${artX + artSize},${artY + artSize}`,
        "-stroke",
        "none"
      );
    } else {
      const cx = artX + Math.round(artSize / 2);
      const cy = artY + Math.round(artSize / 2);
      const rad = Math.round(artSize * 0.36);
      args.push(
        "-fill",
        motifFillSoft,
        "-stroke",
        hairline,
        "-strokewidth",
        "2",
        "-draw",
        `rectangle ${artX},${artY} ${artX + artSize},${artY + artSize}`,
        "-fill",
        motifFillSoft,
        "-stroke",
        accent,
        "-strokewidth",
        "4",
        "-draw",
        `circle ${cx},${cy} ${cx + rad},${cy}`,
        "-stroke",
        "none"
      );
    }
    textStartY = artY + artSize + Math.round(h * (isTall ? 0.045 : 0.055));
  }

  args.push(
    "-gravity",
    "NorthWest",
    "-fill",
    accent,
    "-draw",
    `roundrectangle ${pillX},${pillY} ${pillX + pillW},${pillY + pillH} 4,4`,
    "-font",
    displayFont,
    "-pointsize",
    String(pillFont + 1),
    "-fill",
    pillInk,
    "-annotate",
    `+${pillX + 18}+${pillY + Math.round((pillH - pillFont) * 0.44)}`,
    escapeMagickText(pillText),
    "-font",
    monoFont,
    "-pointsize",
    String(Math.max(12, Math.round(pillFont * 0.84))),
    "-fill",
    inkMuted,
    "-annotate",
    `+${textLeftX}+${textStartY - Math.round(minDim * 0.036)}`,
    escapeMagickText(`${natureTag}  ·  V${input.versionNumber}`)
  );

  const titleFontSize = isLandscape
    ? Math.max(28, Math.round(minDim * 0.066))
    : isTall
    ? Math.max(36, Math.round(w * 0.058))
    : Math.max(34, Math.round(w * 0.052));
  const subFontSize = isLandscape
    ? Math.max(16, Math.round(minDim * 0.03))
    : Math.max(18, Math.round(w * 0.024));

  const maxTitleChars = Math.max(14, Math.floor(textMaxW / (titleFontSize * 0.52)));
  const maxSubChars = Math.max(18, Math.floor(textMaxW / (subFontSize * 0.56)));
  const titleLines = wrapLines(input.headline, maxTitleChars, 3);
  const subLines = wrapLines(input.subline, maxSubChars, 2);
  const titleLineH = Math.round(titleFontSize * 1.12);
  const subLineH = Math.round(subFontSize * 1.38);

  let cursorY = textStartY;
  for (const line of titleLines) {
    args.push("-font", displayFont, "-pointsize", String(titleFontSize));
    if (!isLight) {
      args.push("-fill", "rgba(0,0,0,0.7)", "-annotate", `+${textLeftX + 3}+${cursorY + 3}`, escapeMagickText(line));
    }
    args.push("-fill", inkPrimary, "-annotate", `+${textLeftX}+${cursorY}`, escapeMagickText(line));
    cursorY += titleLineH;
  }

  cursorY += Math.round(minDim * 0.014);
  for (const line of subLines) {
    args.push(
      "-font",
      bodyFont,
      "-pointsize",
      String(subFontSize + 2),
      "-fill",
      inkSecondary,
      "-annotate",
      `+${textLeftX}+${cursorY}`,
      escapeMagickText(line)
    );
    cursorY += subLineH;
  }

  const footerLineY = h - bottomInset - Math.round(minDim * 0.055);
  const footerTextY = footerLineY + Math.round(minDim * 0.02);
  const footerFont = Math.max(14, Math.round(minDim * 0.021));
  const footerRightEdge = isYouTubeThumb ? Math.round(w * 0.78) : w - padX;
  const artistMetaLine = cleanGraphicText(
    `${input.artistName}  —  ${input.releaseTitle}`,
    isLandscape ? 36 : 44
  );
  const specMetaLine = cleanGraphicText(
    `${input.genre} · ${input.releaseDate} · ${w}x${h}`,
    36
  );

  args.push(
    "-fill",
    "none",
    "-stroke",
    hairline,
    "-strokewidth",
    "2",
    "-draw",
    `line ${textLeftX},${footerLineY} ${footerRightEdge},${footerLineY}`,
    "-stroke",
    "none",
    "-font",
    displayFont,
    "-pointsize",
    String(footerFont + 2),
    "-fill",
    inkPrimary,
    "-annotate",
    `+${textLeftX}+${footerTextY}`,
    escapeMagickText(artistMetaLine)
  );

  if (!isYouTubeThumb) {
    args.push(
      "-gravity",
      "NorthEast",
      "-font",
      monoFont,
      "-pointsize",
      String(Math.max(12, Math.round(footerFont * 0.82))),
      "-fill",
      inkMuted,
      "-annotate",
      `+${padX}+${footerTextY + 2}`,
      escapeMagickText(specMetaLine)
    );
  } else {
    args.push(
      "-gravity",
      "NorthWest",
      "-font",
      monoFont,
      "-pointsize",
      String(Math.max(12, Math.round(footerFont * 0.82))),
      "-fill",
      inkMuted,
      "-annotate",
      `+${textLeftX}+${footerTextY + Math.round(footerFont * 1.45)}`,
      escapeMagickText(specMetaLine)
    );
  }

  args.push("-strip", "png:-");
  return { args, w, h, primary, accent };
}

function renderArtboardPngBuffer(input: ArtboardRenderInput): {
  buffer: Buffer;
  width: number;
  height: number;
  rendererUsed: "imagemagick_native" | "node_png_fallback";
} {
  const { args, w, h, primary, accent } = buildArtboardMagickArgs(input);
  try {
    const proc = spawnSync("convert", args, {
      maxBuffer: 24 * 1024 * 1024,
      timeout: 15_000,
    });
    if (proc.status === 0 && Buffer.isBuffer(proc.stdout) && proc.stdout.length > 128) {
      const inspected = inspectCoverImageBuffer(proc.stdout);
      if (inspected.ok && inspected.format === "PNG") {
        return {
          buffer: proc.stdout,
          width: inspected.width || w,
          height: inspected.height || h,
          rendererUsed: "imagemagick_native",
        };
      }
    }
  } catch {
    /* fallback below when ImageMagick binary is unavailable */
  }

  const fallbackBuf = buildMinimalSolidPng(w, h, primary, accent);
  const inspectedFallback = inspectCoverImageBuffer(fallbackBuf);
  return {
    buffer: fallbackBuf,
    width: inspectedFallback.width || w,
    height: inspectedFallback.height || h,
    rendererUsed: "node_png_fallback",
  };
}

async function renderArtboardPngBufferAsync(input: ArtboardRenderInput): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
  rendererUsed: "imagemagick_native" | "node_png_fallback";
}> {
  const { args, w, h, primary, accent } = buildArtboardMagickArgs(input);
  try {
    const { stdout } = await execFileAsync("convert", args, {
      encoding: "buffer",
      maxBuffer: 24 * 1024 * 1024,
      timeout: 15_000,
    });
    if (Buffer.isBuffer(stdout) && stdout.length > 128) {
      const inspected = inspectCoverImageBuffer(stdout);
      if (inspected.ok && inspected.format === "PNG") {
        return {
          buffer: stdout,
          width: inspected.width || w,
          height: inspected.height || h,
          rendererUsed: "imagemagick_native",
        };
      }
    }
  } catch {
    /* fallback below when ImageMagick binary is unavailable */
  }

  const fallbackBuf = buildMinimalSolidPng(w, h, primary, accent);
  const inspectedFallback = inspectCoverImageBuffer(fallbackBuf);
  return {
    buffer: fallbackBuf,
    width: inspectedFallback.width || w,
    height: inspectedFallback.height || h,
    rendererUsed: "node_png_fallback",
  };
}

async function renderCampaignGraphicToPngAsync(params: {
  workspaceId: string;
  releaseId: string;
  template: CampaignDeliverableTemplate;
  headline: string;
  subline: string;
  artistName: string;
  releaseTitle: string;
  releaseDate: string;
  genre: string;
  offsetLabel: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  versionNumber: number;
  coverPath?: string | null;
  styleSignature?: ArtistStyleSignature;
}): Promise<{
  url: string;
  width: number;
  height: number;
  sha256: string;
  sizeBytes: number;
  rendererUsed: "imagemagick_native" | "node_png_fallback";
}> {
  const { width, height } = params.template.primaryDimensions;
  const rendered = await renderArtboardPngBufferAsync({
    width,
    height,
    deliverableKey: params.template.key,
    primaryColor: params.primaryColor,
    secondaryColor: params.secondaryColor,
    accentColor: params.accentColor,
    stageLabel: params.template.stage.replace(/_/g, " "),
    offsetLabel: params.offsetLabel,
    releaseTitle: params.releaseTitle,
    artistName: params.artistName,
    headline: params.headline,
    subline: params.subline,
    releaseDate: params.releaseDate,
    genre: params.genre,
    compositionFamilyId: params.template.compositionFamilyId,
    versionNumber: params.versionNumber,
    deliveryNature: params.template.deliveryNature,
    coverPath: params.coverPath,
    styleSignature: params.styleSignature,
  });

  const stored = storeCoverImageBuffer({
    workspaceId: params.workspaceId,
    releaseId: params.releaseId,
    ext: ".png",
    buffer: rendered.buffer,
  });

  return {
    url: stored.publicPath,
    width: rendered.width,
    height: rendered.height,
    sha256: stored.sha256,
    sizeBytes: stored.sizeBytes,
    rendererUsed: rendered.rendererUsed,
  };
}

export function renderCampaignVariantPngBuffer(params: {
  release: ReleaseRecord;
  deliverable: CampaignDeliverableRecord;
  variantId?: string;
}): {
  buffer: Buffer;
  width: number;
  height: number;
  variantLabel: string;
  rendererUsed: "imagemagick_native" | "node_png_fallback";
} {
  const pkg = params.release.campaignPackage as ReleaseCampaignPackageRecord | undefined;
  const palette = pkg?.contextBrief?.visualPalette || ["#18181B", "#27272A", "#FF1E1E"];
  const variant = params.variantId
    ? params.deliverable.platformVariants.find((v) => v.id === params.variantId)
    : undefined;
  const targetWidth = variant?.width || params.deliverable.primaryDimensions.width;
  const targetHeight = variant?.height || params.deliverable.primaryDimensions.height;
  const variantLabel = variant
    ? `${variant.platform.toLowerCase().replace(/\s+/g, "_")}_${variant.width}x${variant.height}`
    : `${targetWidth}x${targetHeight}`;

  const coverPath = resolveVerifiedCoverPath(params.release.coverUrl);
  const rendered = renderArtboardPngBuffer({
    width: targetWidth,
    height: targetHeight,
    deliverableKey: params.deliverable.key,
    primaryColor: palette[0] || "#18181B",
    secondaryColor: palette[1] || "#27272A",
    accentColor: palette[2] || "#FF1E1E",
    stageLabel: params.deliverable.stage.replace(/_/g, " "),
    offsetLabel: params.deliverable.offsetLabel,
    releaseTitle: params.release.title,
    artistName: pkg?.artistName || params.release.artistName || "Artist",
    headline: params.deliverable.headline,
    subline: params.deliverable.subline,
    releaseDate: params.release.releaseDate,
    genre: params.release.genre || "Contemporary",
    compositionFamilyId: params.deliverable.compositionFamilyId,
    versionNumber: params.deliverable.versionNumber,
    deliveryNature: params.deliverable.deliveryNature,
    coverPath,
    styleSignature: pkg?.contextBrief?.styleSignature,
  });

  return {
    buffer: rendered.buffer,
    width: rendered.width,
    height: rendered.height,
    variantLabel,
    rendererUsed: rendered.rendererUsed,
  };
}

function resolveOffsetLabel(dayOffset: number): string {
  if (dayOffset === 0) return "Release Day";
  return dayOffset < 0 ? `T${dayOffset}d` : `T+${dayOffset}d`;
}

function interpolateTemplateText(
  tpl: string,
  tokens: Record<string, string>
): string {
  let out = tpl;
  for (const [k, v] of Object.entries(tokens)) {
    out = out.replace(new RegExp(`\\{\\{${k}\\}\\}`, "g"), v);
  }
  return out;
}

function extractRealLyricExcerpt(release: ReleaseRecord): string {
  const fullText = String(release.lyrics?.fullText || release.lyrics?.plainText || "").trim();
  if (fullText) {
    const lines = fullText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 6);
    if (lines.length > 0) {
      return lines.slice(0, 2).join(" / ").slice(0, 120);
    }
  }
  if (Array.isArray(release.lyrics?.lines) && release.lyrics.lines.length > 0) {
    const joined = release.lyrics.lines
      .slice(0, 2)
      .map((l: any) => String(l?.text || l || "").trim())
      .filter(Boolean)
      .join(" / ");
    if (joined) return joined.slice(0, 120);
  }
  if (release.songStory && release.songStory.trim().length > 8) {
    return release.songStory.trim().slice(0, 110);
  }
  return `${release.title} — Add lyric lines in Release Overview to customize quote card`;
}

function resolveSmartLink(release: ReleaseRecord, stage?: CampaignStage): string {
  const canonical = resolveCanonicalReleaseLinks(release, stage);
  return canonical.activeLinkForStage || canonical.publicHubPath || `/r/${encodeURIComponent(release.id)}`;
}

function evaluateDnaReadiness(
  release: ReleaseRecord,
  artistDNA: (ArtistDNARecord & Record<string, any>) | null,
  verifiedCoverPath?: string | null,
  remixSeed?: number
): {
  dnaCompletenessScore: number;
  missingDnaFields: string[];
  honestReadinessNotes: string[];
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgHex: string;
  styleSignature: ArtistStyleSignature;
  avoidTerms: string[];
} {
  const missingDnaFields: string[] = [];
  const honestReadinessNotes: string[] = [];
  const prefs = artistDNA?.preferences || {};

  if (!artistDNA?.genre && !release.genre) missingDnaFields.push("genre");
  if (!artistDNA?.visualDirection && !prefs?.preferredVisualDirection) missingDnaFields.push("visualDirection");
  if (!prefs?.preferredColours?.primary && !prefs?.preferredColours?.accent) missingDnaFields.push("preferredColours");
  if (!artistDNA?.bio) missingDnaFields.push("bio");
  if (!artistDNA?.soundDescription) missingDnaFields.push("soundDescription");

  const completedChecks = 5 - missingDnaFields.length;
  const dnaCompletenessScore = Math.max(20, Math.round((completedChecks / 5) * 100));

  if (!artistDNA) {
    honestReadinessNotes.push(
      "Artist DNA profile has not been configured yet; campaign pack generated a unique genre-matched visual identity without inventing aesthetic claims."
    );
  } else if (missingDnaFields.length > 0) {
    honestReadinessNotes.push(
      `Artist DNA fields missing (${missingDnaFields.join(", ")}); deterministic style fingerprint applied so this release stays visually distinct.`
    );
  }

  if (!verifiedCoverPath) {
    honestReadinessNotes.push(
      release.coverUrl
        ? "Release cover reference could not be verified on disk; artboards rendered with Artist DNA geometric frames until a valid PNG/JPEG/WEBP cover is attached."
        : "Master release cover artwork is not attached yet; artboards rendered with Artist DNA geometric frames until cover upload."
    );
  }
  if (!release.lyrics?.fullText && !release.lyrics?.plainText && !(Array.isArray(release.lyrics?.lines) && release.lyrics.lines.length > 0)) {
    honestReadinessNotes.push(
      "Release lyrics are not uploaded yet; Lyric Spotlight uses song story/title theme instead of inventing lyrics."
    );
  }

  const overrideText =
    typeof release.visualDirectionOverride === "string"
      ? release.visualDirectionOverride
      : release.visualDirectionOverride && typeof release.visualDirectionOverride === "object"
        ? [
            release.visualDirectionOverride.visualMood,
            release.visualDirectionOverride.preferredImagery,
            release.visualDirectionOverride.typographyCharacter,
            release.visualDirectionOverride.directionNotes,
          ]
            .filter(Boolean)
            .join(" ")
        : "";

  const moodContext = [
    overrideText,
    artistDNA?.visualDirection,
    prefs?.preferredVisualDirection,
    artistDNA?.soundDescription,
  ]
    .filter(Boolean)
    .join(" ");

  const rawThemeMode = prefs?.themeMode;
  const themeMode =
    rawThemeMode === "light" || rawThemeMode === "dark" ? rawThemeMode : "auto";
  const typographyMood =
    typeof prefs?.typographyMood === "string"
      ? (prefs.typographyMood as StyleTypographyMood)
      : undefined;

  const styleSignature = deriveArtistStyleSignature({
    workspaceId: release.workspaceId,
    releaseId: release.id,
    artistName: release.artistName || artistDNA?.artistName || "Artist",
    genre: release.genre || artistDNA?.genre || "Contemporary",
    visualMood: moodContext,
    visualVibe:
      typeof prefs?.visualVibe === "string"
        ? prefs.visualVibe
        : typeof release.visualDirectionOverride === "string"
          ? release.visualDirectionOverride
          : release.visualDirectionOverride?.visualMood,
    themeMode,
    typographyMood,
    customPrimary: prefs?.preferredColours?.primary || prefs?.brandColors?.[0],
    customSecondary: prefs?.preferredColours?.secondary || prefs?.brandColors?.[1],
    customAccent: prefs?.preferredColours?.accent || prefs?.brandColors?.[2],
    seedOffset: typeof remixSeed === "number" && Number.isFinite(remixSeed) ? remixSeed : 0,
  });

  const avoidRaw = [
    ...(Array.isArray(prefs?.thingsToAvoid) ? prefs.thingsToAvoid : []),
    typeof prefs?.antiReferences === "string" ? prefs.antiReferences : "",
  ]
    .join(",")
    .split(/[,;\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 3);

  return {
    dnaCompletenessScore,
    missingDnaFields,
    honestReadinessNotes,
    primaryColor: styleSignature.primaryHex,
    secondaryColor: styleSignature.secondaryHex,
    accentColor: styleSignature.accentHex,
    bgHex: styleSignature.bgHex,
    styleSignature,
    avoidTerms: avoidRaw,
  };
}

function buildDeterministicCaptionAndHashtags(input: {
  template: CampaignDeliverableTemplate;
  release: ReleaseRecord;
  artistName: string;
  genre: string;
  smartLinkUrl: string;
  headline: string;
  subline: string;
  lyricExcerpt?: string;
  sonicDirection?: string;
  directionOverride?: string;
}): {
  caption: string;
  hashtags: string[];
  cta: string;
} {
  const { template, release, artistName, genre, smartLinkUrl, directionOverride } = input;
  const tagGenre = `#${genre.replace(/[^a-zA-Z0-9]/g, "") || "Music"}`;
  const tagArtist = `#${artistName.replace(/[^a-zA-Z0-9]/g, "") || "IndependentArtist"}`;
  const hashtags = Array.from(
    new Set([tagArtist, tagGenre, ...template.copyStructure.hashtagFocus])
  ).slice(0, 6);

  const extraNote = directionOverride ? ` (${directionOverride.trim()})` : "";
  const cleanTitle = cleanGraphicText(release.title, 80);
  const releaseType = release.releaseType || "Single";
  const storySnippet = release.songStory ? cleanGraphicText(release.songStory, 130) : "";
  const sonicSnippet = input.sonicDirection ? cleanGraphicText(input.sonicDirection, 110) : "";
  const lyricSnippet = input.lyricExcerpt ? cleanGraphicText(input.lyricExcerpt, 110) : "";

  let body = "";
  switch (template.key) {
    case "cover_art_direction":
      body = `First glimpse into the visual world of "${cleanTitle}". ${
        storySnippet || `A new ${genre} ${releaseType.toLowerCase()} arriving ${release.releaseDate}.`
      }`;
      break;
    case "press_onesheet_bio":
      body = `${artistName} introduces upcoming ${genre} ${releaseType} "${cleanTitle}", arriving ${release.releaseDate}.${
        storySnippet ? ` ${storySnippet}` : ""
      }${release.producer ? ` Produced by ${cleanGraphicText(release.producer, 50)}.` : ""}`;
      break;
    case "presave_smartlink_hero":
      body = `"${cleanTitle}" drops ${release.releaseDate}. Locking in your pre-save puts it straight into your library at midnight.`;
      break;
    case "sound_dna_story_carousel":
      body = `Inside the sound of "${cleanTitle}": ${
        sonicSnippet || storySnippet || `${genre} textures built for late-night listening.`
      } Swipe for the full studio story.`;
      break;
    case "release_date_announcement":
      body = `Mark ${release.releaseDate} — "${cleanTitle}" (${releaseType}) is officially on the calendar.`;
      break;
    case "dsp_curator_pitch_pack":
      body = `Editorial pitch focus for "${cleanTitle}" (${artistName}, ${genre}, ${release.releaseDate}): ${
        sonicSnippet || "Atmospheric arrangement anchored by intimate vocal presence."
      }${storySnippet ? ` Theme: ${storySnippet}` : ""}`;
      break;
    case "teaser_reel_storyboard_1":
      body = `First preview from "${cleanTitle}" — full ${releaseType.toLowerCase()} lands ${release.releaseDate}.`;
      break;
    case "countdown_7day_story":
      body = `48 hours until "${cleanTitle}" drops on ${release.releaseDate}. Turn on release reminders so you catch it at midnight.`;
      break;
    case "pre_save_24h_reminder":
      body = `Tonight at midnight: "${cleanTitle}" goes live everywhere. Last hours to lock your pre-save.`;
      break;
    case "out_now_hero_poster":
      body = `"${cleanTitle}" is OUT NOW on every streaming platform.${
        storySnippet ? ` ${storySnippet}` : ""
      } Thank you for listening from day one.`;
      break;
    case "streaming_canvas_banners":
      body = `New "${cleanTitle}" era visual headers are live across artist profiles.`;
      break;
    case "youtube_visualizer_thumb":
      body = `Official Audio & Visualizer for "${cleanTitle}" by ${artistName} (${genre}).${
        release.producer ? ` Produced by ${cleanGraphicText(release.producer, 45)}.` : ""
      }`;
      break;
    case "fan_thank_you_card":
      body = `Grateful to everyone spinning "${cleanTitle}" since release day — tell me which moment or lyric sits with you most.`;
      break;
    case "lyric_spotlight_quote":
      body = `${lyricSnippet ? `"${lyricSnippet}" — ` : ""}From "${cleanTitle}". ${
        storySnippet || "Built around the heart of this record."
      }`;
      break;
    case "performance_session_storyboard":
      body = `Stripped-back live take of "${cleanTitle}" — keeping the focus on vocal tone and chord feel.`;
      break;
    case "listener_milestone_reaction":
      body = `Seeing "${cleanTitle}" land in your everyday rotations and weekend drives means everything. Tag me where you're listening.`;
      break;
    case "month_one_recap_bridge":
      body = `Three weeks since "${cleanTitle}" released — thank you for keeping this chapter moving. Follow along for what comes next.`;
      break;
    default:
      body = `"${cleanTitle}" by ${artistName} (${release.releaseDate}). ${storySnippet}`;
  }

  const footer = `${template.copyStructure.ctaLabel}: ${smartLinkUrl}${extraNote}`.replace(/\s+/g, " ").trim();
  const maxBodyLen = Math.max(48, template.copyStructure.maxCaptionChars - footer.length - 1);
  let cleanBody = body.replace(/\s+/g, " ").trim();
  if (cleanBody.length > maxBodyLen) {
    cleanBody = cleanBody.slice(0, Math.max(24, maxBodyLen - 1)).trimEnd() + "…";
  }

  const caption = `${cleanBody} ${footer}`.replace(/\s+/g, " ").trim();
  return {
    caption,
    hashtags,
    cta: template.copyStructure.ctaLabel,
  };
}

function runDeliverableQc(input: {
  template: CampaignDeliverableTemplate;
  release: ReleaseRecord;
  caption: string;
  cta: string;
  visualPreviewUrl: string;
  visualWidth: number;
  visualHeight: number;
  avoidTerms: string[];
}): { qcPassed: boolean; qcChecks: CampaignDeliverableQcCheck[] } {
  const checks: CampaignDeliverableQcCheck[] = [];

  const dimsOk =
    input.visualWidth >= Math.min(input.template.exportSpecs.minWidth, input.template.primaryDimensions.width) &&
    input.visualHeight > 0;
  checks.push({
    id: "qc_dimensions",
    label: "Platform Resolution & PNG Output",
    passed: dimsOk && input.visualPreviewUrl.startsWith("/uploads/covers/") && input.visualPreviewUrl.endsWith(".png"),
    detail: `${input.visualWidth}×${input.visualHeight} PNG stored cleanly`,
  });

  const copyOk =
    input.caption.trim().length >= 24 &&
    input.caption.trim().length <= input.template.copyStructure.maxCaptionChars + 40 &&
    input.cta.trim().length >= 6;
  checks.push({
    id: "qc_copy_length",
    label: "Copy, CTA & Caption Bounds",
    passed: copyOk,
    detail: `${input.caption.length}/${input.template.copyStructure.maxCaptionChars} chars with clear CTA`,
  });

  const lowerCaption = input.caption.toLowerCase();
  const violatedTerm = input.avoidTerms.find((term) => lowerCaption.includes(term));
  checks.push({
    id: "qc_dna_guardrails",
    label: "Artist DNA Guardrails & Exclusions",
    passed: !violatedTerm,
    detail: violatedTerm
      ? `Detected excluded keyword "${violatedTerm}" from Artist DNA`
      : "No Artist DNA excluded terms detected",
  });

  if (input.template.deliveryNature === "storyboard_and_visual_frame") {
    checks.push({
      id: "qc_honest_provenance",
      label: "Honest Video Storyboard Labeling",
      passed: Boolean(input.template.storyboardTemplate && input.template.storyboardTemplate.shots.length > 0),
      detail: "Marked explicitly as Storyboard & Visual Frame Pack (no fake MP4 claim)",
    });
  } else {
    checks.push({
      id: "qc_cover_anchor",
      label: "Release Metadata & Visual Alignment",
      passed: Boolean(input.release.title && input.release.releaseDate),
      detail: input.release.coverUrl
        ? "Anchored with release cover URL & metadata"
        : "Grounded in release metadata (master cover upload recommended)",
    });
  }

  return {
    qcPassed: checks.every((c) => c.passed),
    qcChecks: checks,
  };
}

export function validateFactualGrounding(input: {
  text: string;
  release: Partial<ReleaseRecord>;
  artistDNA?: Partial<ArtistDNARecord> | null;
}): { ok: boolean; violations: string[] } {
  const text = String(input.text || "").trim();
  if (!text) return { ok: true, violations: [] };

  const violations: string[] = [];
  const sourceFacts = [
    input.release.title,
    input.release.artistName,
    input.release.songStory,
    input.release.genre,
    (input.release as any).notes,
    (input.release as any).featuredArtists,
    (input.artistDNA as any)?.bio,
    input.artistDNA?.soundDescription,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  // 1. Fabricated press quotes / publication praise
  const pressPattern =
    /\b(pitchfork|rolling stone|billboard|nme|complex|the fader|stereogum|consequence|grammy|brit awards?|bet awards?|mtv|xxlmag)\b.*?\b(gave|rated?|named|called|score[sd]?|review(?:ed)?|nominat|won|9\.\d|10\/10|track of the year|album of the year)\b|\b(press quote|track of the year|album of the year|9\.\d\/10|10\/10)\b/i;
  if (pressPattern.test(text) && !sourceFacts.includes("pitchfork") && !sourceFacts.includes("track of the year")) {
    violations.push("Fabricated press quote or editorial rating not present in verified release metadata");
  }

  // 2. Fabricated stream / view / listener metrics
  const streamPattern =
    /\b(?:\d+(?:\.\d+)?\s*(?:k|m|b|million|billion|thousand)\s*(?:streams?|plays?|views?|monthly listeners?)|hit\s+\d+\s*(?:k|m|million|thousand)?\s*(?:streams?|plays?))\b/i;
  if (streamPattern.test(text)) {
    violations.push("Fabricated stream count or listener milestone not backed by verified release records");
  }

  // 3. Fabricated remix or unverified featured artist
  const remixFeatMatch = text.match(/\b(?:official\s+remix\s+(?:featuring|feat\.?|ft\.?)|remix\s+(?:with|featuring|feat\.?|ft\.?))\s+([A-Z][a-zA-Z0-9'&-]+(?:\s+[A-Z][a-zA-Z0-9'&-]+)?)/i);
  if (remixFeatMatch) {
    const claimedGuest = remixFeatMatch[1].trim().toLowerCase();
    if (!sourceFacts.includes(claimedGuest) && !sourceFacts.includes("remix")) {
      violations.push(`Fabricated remix or guest feature claim ("${remixFeatMatch[1].trim()}") not in release credits`);
    }
  }

  // 4. Fabricated chart rankings
  const chartPattern =
    /\b(?:number\s*1|#\s*1|top\s*(?:5|10|20|40|50|100))\s+(?:on\s+)?(?:billboard|hot\s*100|spotify\s*(?:viral|global|top)|apple\s*music|itunes|uk\s*charts?|official\s*charts?)|\bbillboard\s+hot\s+100\b/i;
  if (chartPattern.test(text)) {
    violations.push("Fabricated chart ranking claim not verified in release metadata");
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}

function resolveStoryboardVideoEligibility(release: ReleaseRecord): {
  rightsCleared: boolean;
  audioPath: string | null;
} {
  const splits = (release.splits || {}) as Record<string, any>;
  const clearance = String(splits.sampleClearance || "").trim().toLowerCase();
  const rightsCleared =
    clearance !== "uncleared" &&
    clearance !== "disputed" &&
    clearance !== "pending_clearance" &&
    clearance !== "needs_clearance" &&
    splits.masterAudioConfirmed !== false;

  const candidateAssetId =
    splits.masterAudioAssetId ||
    release.masterAudioAssetId ||
    release.audioAssetId;

  let audioPath: string | null = null;
  if (candidateAssetId) {
    const asset = db.getInternalAssetById(candidateAssetId, release.workspaceId);
    if (asset?.storageKey) {
      const resolved = resolveConfinedAudioPath(asset.storageKey);
      if (resolved && fs.existsSync(resolved)) {
        audioPath = resolved;
      }
    }
  }

  return { rightsCleared, audioPath };
}

function buildStageBreakdown(deliverables: CampaignDeliverableRecord[]) {
  const order: CampaignStage[] = ["foundation", "pre_release", "release_day", "post_release"];
  return order.map((stage) => {
    const items = deliverables.filter((d) => d.stage === stage);
    const meta = CAMPAIGN_STAGE_META[stage];
    return {
      stage,
      label: meta.label,
      windowLabel: meta.windowLabel,
      summary: meta.summary,
      totalCount: items.length,
      approvedCount: items.filter((i) => i.approvalStatus === "approved").length,
      postedCount: items.filter((i) => i.artistStatus === "posted").length,
    };
  });
}

function recomputePromoPackSummary(promoPack: ReleasePromoPackRecord, pkgDelivered: boolean): ReleasePromoPackRecord {
  const approvedCount = promoPack.posts.filter((p) => p.approvalStatus === "approved").length;
  const pendingApprovalCount = promoPack.posts.filter((p) => p.approvalStatus === "pending_approval").length;
  const adjustmentRequestedCount = promoPack.posts.filter((p) => p.approvalStatus === "adjustment_requested").length;
  const postsWithPlaceholdersCount = promoPack.posts.filter((p) => p.hasPlaceholders).length;
  promoPack.qcSummary = {
    totalPosts: promoPack.posts.length,
    approvedCount,
    pendingApprovalCount,
    adjustmentRequestedCount,
    postsWithPlaceholdersCount,
  };
  if (pkgDelivered && adjustmentRequestedCount === 0 && approvedCount === promoPack.posts.length) {
    promoPack.status = "delivered";
  } else if (adjustmentRequestedCount > 0) {
    promoPack.status = "changes_requested";
  } else if (approvedCount === promoPack.posts.length && promoPack.posts.length > 0) {
    promoPack.status = "approved";
  } else {
    promoPack.status = "pending_founder_review";
  }
  promoPack.updatedAt = new Date().toISOString();
  return promoPack;
}

function recomputePackageSummary(pkg: ReleaseCampaignPackageRecord): ReleaseCampaignPackageRecord {
  const approvedCount = pkg.deliverables.filter((d) => d.approvalStatus === "approved").length;
  const pendingApprovalCount = pkg.deliverables.filter((d) => d.approvalStatus === "pending_approval").length;
  const adjustmentRequestedCount = pkg.deliverables.filter(
    (d) => d.approvalStatus === "adjustment_requested"
  ).length;
  const qcPassedCount = pkg.deliverables.filter((d) => d.qcPassed).length;

  pkg.qcSummary = {
    totalDeliverables: pkg.deliverables.length,
    qcPassedCount,
    approvedCount,
    pendingApprovalCount,
    adjustmentRequestedCount,
  };
  pkg.stageBreakdown = buildStageBreakdown(pkg.deliverables);

  if (pkg.promoPack) {
    recomputePromoPackSummary(pkg.promoPack, pkg.status === "delivered");
  }

  const promoHasAdjustments = Boolean(pkg.promoPack && pkg.promoPack.qcSummary.adjustmentRequestedCount > 0);
  const promoUnapprovedCount = pkg.promoPack
    ? pkg.promoPack.posts.filter((p) => p.approvalStatus !== "approved").length
    : 0;

  if (pkg.status !== "delivered" && pkg.status !== "failed") {
    if (adjustmentRequestedCount > 0 || promoHasAdjustments) {
      pkg.status = "changes_requested";
    } else if (approvedCount === pkg.deliverables.length && pkg.deliverables.length > 0 && promoUnapprovedCount === 0) {
      pkg.status = "approved_ready_to_deliver";
      pkg.approvedAt = pkg.approvedAt || new Date().toISOString();
    } else {
      pkg.status = "pending_founder_review";
    }
  }
  pkg.updatedAt = new Date().toISOString();
  return pkg;
}

function extractPromoDetailsFromContext(
  _workspaceId: string,
  release: ReleaseRecord,
  artistDNA: (ArtistDNARecord & Record<string, any>) | null,
  overrideDetails?: PromoPackDetails | null
): PromoPackDetails {
  const social = artistDNA?.socialLinks || {};
  const instagramHandle = typeof social.instagram === "string" && social.instagram.trim()
    ? social.instagram.trim()
    : typeof social.tiktok === "string" && social.tiktok.trim()
    ? social.tiktok.trim()
    : undefined;
  const cleanedSocial = instagramHandle
    ? instagramHandle.startsWith("http")
      ? instagramHandle
      : instagramHandle.startsWith("@")
      ? instagramHandle
      : `@${instagramHandle}`
    : undefined;

  const base: PromoPackDetails = {
    bookingEmail: typeof (artistDNA as any)?.bookingEmail === "string" && (artistDNA as any).bookingEmail.trim()
      ? (artistDNA as any).bookingEmail.trim()
      : typeof (artistDNA as any)?.preferences?.bookingEmail === "string" && (artistDNA as any).preferences.bookingEmail.trim()
      ? (artistDNA as any).preferences.bookingEmail.trim()
      : undefined,
    downloadUrl: resolveSmartLink(release, "release_day").startsWith("http")
      ? resolveSmartLink(release, "release_day")
      : undefined,
    socialHandle: cleanedSocial,
  };

  if (!overrideDetails) return base;
  const merged: PromoPackDetails = { ...base };
  for (const key of Object.keys(PROMO_PACK_DETAILS_FIELD_LABELS) as Array<keyof PromoPackDetails>) {
    const val = overrideDetails[key];
    if (typeof val === "string") {
      const clean = cleanGraphicText(val, 140);
      if (clean) merged[key] = clean;
      else if (val === "") delete merged[key];
    }
  }
  return merged;
}

async function buildPromoPackForReleaseAsync(params: {
  release: ReleaseRecord;
  artistDNA: (ArtistDNARecord & Record<string, any>) | null;
  artistName: string;
  genre: string;
  verifiedCoverPath: string | null;
  verifiedArtistPhotoPath: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgHex?: string;
  styleSignature?: ArtistStyleSignature;
  details: PromoPackDetails;
  existingPromoPack?: ReleasePromoPackRecord;
  actor?: { id: string; name: string; role: string };
}): Promise<ReleasePromoPackRecord> {
  const now = new Date().toISOString();
  const lyricExcerpt = extractRealLyricExcerpt(params.release);
  const smartLink = resolveSmartLink(params.release, "release_day");
  const missingFieldSet = new Set<keyof PromoPackDetails>();
  const renderedPostTiles: Array<{
    index: number;
    key: PromoPackPostKey;
    title: string;
    compositionDirection: string;
    hasPlaceholders: boolean;
    pngBuffer: Buffer;
  }> = [];

  const posts: PromoPackPostRecord[] = [];
  for (const tpl of PROMO_PACK_TEMPLATES) {
    const prev = params.existingPromoPack?.posts.find((p) => p.key === tpl.key);
    for (const fKey of tpl.requiredRealOrPlaceholderFields) {
      if (!String(params.details[fKey] || "").trim()) {
        missingFieldSet.add(fKey);
      }
    }

    const renderRes = await renderPromoPackPosterPngAsync({
      postTemplate: tpl,
      artistName: params.artistName,
      releaseTitle: params.release.title,
      releaseType: params.release.releaseType || "Single",
      genre: params.genre,
      releaseDate: params.release.releaseDate,
      songStory: params.release.songStory,
      lyrics: lyricExcerpt,
      smartLink,
      primaryHex: params.accentColor,
      accentHex: params.primaryColor,
      secondaryHex: params.secondaryColor,
      bgHex: params.bgHex || params.styleSignature?.bgHex || "#0B0C10",
      styleSignature: params.styleSignature,
      coverPath: params.verifiedCoverPath,
      artistPhotoPath: params.verifiedArtistPhotoPath,
      details: params.details,
    });

    const stored = storeCoverImageBuffer({
      workspaceId: params.release.workspaceId,
      releaseId: params.release.id,
      ext: ".png",
      buffer: renderRes.buffer,
    });

    renderedPostTiles.push({
      index: tpl.index,
      key: tpl.key,
      title: tpl.title,
      compositionDirection: tpl.compositionDirection,
      hasPlaceholders: renderRes.missingPlaceholders.length > 0,
      pngBuffer: renderRes.buffer,
    });

    posts.push({
      index: tpl.index,
      id: tpl.id,
      key: tpl.key,
      title: tpl.title,
      creativePurpose: tpl.creativePurpose,
      compositionFamilyId: tpl.compositionFamilyId,
      compositionDirection: tpl.compositionDirection,
      artDirectionNotes: tpl.artDirectionNotes,
      width: 1080,
      height: 1080,
      aspectRatio: "1:1",
      visualPreviewUrl: stored.publicPath,
      visualPreviewSha256: stored.sha256,
      visualPreviewSizeBytes: stored.sizeBytes,
      rendererUsed: renderRes.rendererUsed,
      usedCoverArt: renderRes.usedCoverArt,
      usedArtistPhoto: renderRes.usedArtistPhoto,
      hasPlaceholders: renderRes.missingPlaceholders.length > 0,
      missingPlaceholders: renderRes.missingPlaceholders,
      approvalStatus: prev?.approvalStatus || "pending_approval",
      versionNumber: prev ? prev.versionNumber + 1 : 1,
      reviewedAt: prev?.reviewedAt,
      reviewedByName: prev?.reviewedByName,
      founderActorId: prev?.founderActorId,
      adjustmentReason: prev?.adjustmentReason,
      internalFounderNote: prev?.internalFounderNote,
      internalQcNotes: [
        ...renderRes.rendererNotes,
        `Artist photo used: ${renderRes.usedArtistPhoto ? "yes" : "no"}`,
        `Cover art used: ${renderRes.usedCoverArt ? "yes" : "no"}`,
      ],
      deliveredAssetId: prev?.deliveredAssetId,
      updatedAt: now,
    });
  }

  const missingFields = Array.from(missingFieldSet).map((key) => ({
    key,
    label: PROMO_PACK_DETAILS_FIELD_LABELS[key].label,
    placeholderToken: PROMO_PACK_DETAILS_FIELD_LABELS[key].placeholderToken,
  }));

  const honestNotices: string[] = [];
  if (!params.verifiedArtistPhotoPath) {
    honestNotices.push("No verified Artist Portrait/Photo uploaded; poster slots use release cover/illustrated silhouette without fabricating artist photography.");
  }
  if (!params.verifiedCoverPath) {
    honestNotices.push("No master release cover image attached yet; vinyl/release plates use Artist DNA identity framing.");
  }
  if (missingFields.length > 0) {
    honestNotices.push(
      `${missingFields.length} real promo detail field(s) not provided (${missingFields.map((m) => m.label).slice(0, 4).join(", ")}${missingFields.length > 4 ? ", ..." : ""}) — rendered cleanly as editable placeholders with zero invented events or contacts.`
    );
  }

  const sheetBuffer = await renderPromoPackContactSheetPngAsync({
    artistName: params.artistName,
    releaseTitle: params.release.title,
    genre: params.genre,
    themeMode: params.styleSignature?.themeMode,
    bgHex: params.bgHex || params.styleSignature?.bgHex,
    displayFont: params.styleSignature?.displayFont,
    monoFont: params.styleSignature?.monoFont,
    paletteHexes: [
      params.accentColor,
      params.primaryColor,
      params.secondaryColor,
      params.bgHex || params.styleSignature?.bgHex || "#0B0C10",
    ],
    honestNotice:
      honestNotices[0] || "All 10 1080x1080 promo designs generated using verified Artist DNA and real campaign inputs.",
    items: renderedPostTiles,
  });

  const sheetStored = storeCoverImageBuffer({
    workspaceId: params.release.workspaceId,
    releaseId: params.release.id,
    ext: ".png",
    buffer: sheetBuffer,
  });

  return recomputePromoPackSummary(
    {
      enabled: true,
      libraryVersion: PROMO_PACK_LIBRARY_VERSION,
      status: "pending_founder_review",
      contactSheetUrl: sheetStored.publicPath,
      contactSheetSha256: sheetStored.sha256,
      contactSheetSizeBytes: sheetStored.sizeBytes,
      promoDetails: params.details,
      missingFields,
      honestNotices,
      usedCoverArt: Boolean(params.verifiedCoverPath),
      usedArtistPhoto: Boolean(params.verifiedArtistPhotoPath),
      posts,
      qcSummary: {
        totalPosts: posts.length,
        approvedCount: 0,
        pendingApprovalCount: posts.length,
        adjustmentRequestedCount: 0,
        postsWithPlaceholdersCount: posts.filter((p) => p.hasPlaceholders).length,
      },
      promoPackAssetIds: params.existingPromoPack?.promoPackAssetIds || [],
      updatedAt: now,
    },
    false
  );
}

async function maybeEnrichCopyWithGemini(params: {
  artistName: string;
  release: ReleaseRecord;
  sonicDirection: string;
  visualMood: string;
}): Promise<{
  aiUsed: boolean;
  fallbackUsed: boolean;
  modelUsed?: string;
  headlineHooks?: Record<string, string>;
  note?: string;
}> {
  if (!isGeminiConfigured()) {
    return {
      aiUsed: false,
      fallbackUsed: true,
      note: "GEMINI_API_KEY unconfigured; synthesized using deterministic Artist DNA + template engine.",
    };
  }

  try {
    const templateKeys = CAMPAIGN_TEMPLATES.map((t) => `${t.key}: ${t.purpose}`).join("\n");
    const response = await generateGeminiContent({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: [
                `You are KeedoHub's Production Brain. Draft brief 1-sentence campaign hooks (JSON object keyed by template key) for artist "${params.artistName}", release "${params.release.title}" (${params.release.releaseType}, genre: ${params.release.genre}, drop date: ${params.release.releaseDate}).`,
                `Sonic direction: ${params.sonicDirection}. Visual mood: ${params.visualMood}.`,
                `Never invent stream counts, awards, playlist placements, or unprovided lyrics. Keep each hook under 120 chars.`,
                `Keys:\n${templateKeys}`,
              ].join("\n"),
            },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });
    const text = (response.text || "").trim();
    const parsed = text ? JSON.parse(text) : null;
    if (parsed && typeof parsed === "object") {
      return {
        aiUsed: true,
        fallbackUsed: false,
        modelUsed: getGeminiTextModel(),
        headlineHooks: parsed as Record<string, string>,
      };
    }
  } catch (err: any) {
    return {
      aiUsed: false,
      fallbackUsed: true,
      modelUsed: getGeminiTextModel(),
      note: `Gemini fallback triggered: ${err?.message || "model unavailable"}`,
    };
  }

  return {
    aiUsed: false,
    fallbackUsed: true,
    note: "Deterministic campaign copy fallback applied.",
  };
}

export async function assembleReleaseCampaignPackage(params: {
  releaseId: string;
  actor: { id: string; name: string; role: string };
  forceRegenerate?: boolean;
  simulateAiFailure?: boolean;
  runAiCopyEnrichment?: boolean;
  remixSeed?: number;
  autoApprove?: boolean;
}): Promise<{
  campaignPackage: ReleaseCampaignPackageRecord;
  run: BrainExecutionRunRecord;
  reused: boolean;
}> {
  const release = db.getReleaseByIdGlobal(params.releaseId);
  if (!release) {
    const err: any = new Error("Release not found");
    err.statusCode = 404;
    throw err;
  }
  if (release.status === "cancelled" || release.archived) {
    const err: any = new Error("Cancelled or archived releases cannot assemble campaign packages.");
    err.statusCode = 409;
    throw err;
  }

  const existingPkg = release.campaignPackage as ReleaseCampaignPackageRecord | undefined;
  if (
    existingPkg &&
    !params.forceRegenerate &&
    !params.simulateAiFailure &&
    existingPkg.status !== "failed"
  ) {
    const existingRun =
      (existingPkg.executionRunId ? db.getBrainExecutionRunById(existingPkg.executionRunId) : undefined) ||
      db.createBrainExecutionRun({
        workspaceId: release.workspaceId,
        userId: params.actor.id,
        identity: "artist",
        serviceId: "release_campaign_engine",
        title: `Campaign Package · ${release.title}`,
        executionMode: "deterministic_render",
        currentStage: existingPkg.status === "delivered" ? "delivered" : "review_ready",
        status: "completed",
        attemptCount: 1,
        idempotencyKey: `camp_${release.id}`,
        stageLogs: [],
      });
    return {
      campaignPackage: existingPkg,
      run: existingRun,
      reused: true,
    };
  }

  const workspace = db.getWorkspaceById(release.workspaceId);
  const artistDNA = db.getArtistDNA(release.workspaceId);
  const retrieval = MemoryRetrievalService.retrieve(release.workspaceId, {
    query: `30-day release campaign for ${release.title} (${release.genre || "Contemporary"})`,
    entityType: "release",
    entityId: release.id,
    identityType: "artist",
    limit: 6,
  });

  const artistName =
    release.artistName ||
    artistDNA?.preferences?.stageName ||
    artistDNA?.artistIdentity ||
    workspace?.name ||
    "Artist";
  const genre = release.genre || artistDNA?.genre || "Contemporary";

  const now = new Date().toISOString();
  const idempotencyKey = params.forceRegenerate
    ? `camp_${release.id}_${Date.now()}`
    : `camp_${release.id}`;

  let run = db.createBrainExecutionRun({
    workspaceId: release.workspaceId,
    userId: params.actor.id,
    identity: "artist",
    serviceId: "release_campaign_engine",
    title: `30-Day Campaign Package · ${release.title}`,
    prompt: `Release ${release.title} (${release.releaseType}) by ${artistName} dropping ${release.releaseDate}`,
    executionMode: isGeminiConfigured() ? "ai_image_or_copy" : "deterministic_render",
    currentStage: "context_resolution",
    status: "running",
    startedAt: now,
    attemptCount: existingPkg ? 2 : 1,
    idempotencyKey,
    stageLogs: [
      {
        stage: "context_resolution",
        status: "completed",
        summary: `Resolved Artist DNA (${artistDNA ? "present" : "missing"}), release metadata, and ${retrieval.memories.length} memory signals.`,
        at: now,
      },
    ],
  });

  if (params.simulateAiFailure) {
    const failAt = new Date().toISOString();
    run = db.updateBrainExecutionRun(run.id, {
      status: "failed",
      currentStage: "creative_brief",
      failedStage: "creative_brief",
      errorMessage: "Simulated AI orchestration provider timeout during campaign synthesis.",
      failureHistory: [
        {
          attempt: run.attemptCount,
          stage: "creative_brief",
          error: "Simulated AI orchestration provider timeout during campaign synthesis.",
          at: failAt,
        },
      ],
      stageLogs: [
        ...(run.stageLogs || []),
        {
          stage: "creative_brief",
          status: "failed",
          summary: "Simulated AI provider timeout — retryable cleanly with deterministic fallback.",
          at: failAt,
        },
      ],
    });
    const err: any = new Error("Campaign assembly interrupted at creative_brief; run recorded for safe retry.");
    err.statusCode = 502;
    err.runId = run.id;
    throw err;
  }

  try {
    const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl);
    const dnaReadiness = evaluateDnaReadiness(
      release,
      artistDNA,
      verifiedCoverPath,
      params.remixSeed
    );
    const artDirection = evaluateBriefDirection(release.workspaceId, {
      title: release.title,
      briefText: [artistDNA?.visualDirection, artistDNA?.soundDescription, release.songStory, genre]
        .filter(Boolean)
        .join(" "),
      serviceType: "campaign_kit",
      releaseId: release.id,
    });

    const recommendedCompositionName =
      artDirection.composition?.recommended?.family?.name || "Editorial Centered";
    const uniquenessScore =
      artDirection.antiRepetition?.repetitionRisk === "high"
        ? 55
        : artDirection.antiRepetition?.repetitionRisk === "moderate"
        ? 80
        : 95;

    const aiCopy =
      params.runAiCopyEnrichment === false
        ? {
            aiUsed: false,
            fallbackUsed: true,
            note: "Deterministic synthesis selected.",
          }
        : await maybeEnrichCopyWithGemini({
            artistName,
            release,
            sonicDirection: artistDNA?.soundDescription || genre,
            visualMood: artistDNA?.visualDirection || recommendedCompositionName,
          });

    run = db.updateBrainExecutionRun(run.id, {
      currentStage: "asset_execution",
      stageLogs: [
        ...(run.stageLogs || []),
        {
          stage: "creative_brief",
          status: "completed",
          summary: aiCopy.aiUsed
            ? `AI brief enriched via ${aiCopy.modelUsed}.`
            : aiCopy.note || "Deterministic brief synthesized.",
          at: new Date().toISOString(),
        },
        {
          stage: "planning",
          status: "completed",
          summary: `Planned ${CAMPAIGN_TEMPLATES.length} deliverables across Foundation, Pre-release, Release Day, and Post-release.`,
          at: new Date().toISOString(),
        },
      ],
    });

    const lyricExcerpt = extractRealLyricExcerpt(release);
    const tokens = {
      releaseTitle: release.title,
      artistName,
      releaseType: release.releaseType || "Single",
      releaseDate: release.releaseDate,
      genre,
      lyricExcerpt,
    };

    const deliverables: CampaignDeliverableRecord[] = [];
    for (const tpl of CAMPAIGN_TEMPLATES) {
      const scheduledDate = addDaysToIsoDate(release.releaseDate, tpl.dayOffset) || release.releaseDate;
      const offsetLabel = resolveOffsetLabel(tpl.dayOffset);
      const stageSmartLinkUrl = resolveSmartLink(release, tpl.stage);

      if (tpl.deliverableKind === "carousel") {
        const slideDefs = [
          { slideNum: 1, slideRole: "hook" as const, titleMod: "Slide 1/3: Sonic Inspiration & Roots", headlineSub: "Sonic Roots & Inspiration" },
          { slideNum: 2, slideRole: "narrative" as const, titleMod: "Slide 2/3: Studio Narrative & Mood", headlineSub: "Studio Process & Mood" },
          { slideNum: 3, slideRole: "payoff" as const, titleMod: "Slide 3/3: Pre-Save & Call to Action", headlineSub: "Pre-Save & Action" },
        ];
        for (const sd of slideDefs) {
          const slideHeadline = cleanGraphicText(`${release.title} — ${sd.headlineSub}`, 110);
          const slideSubline = cleanGraphicText(`Chapter ${sd.slideNum} of 3 · ${artistName} (${genre})`, 140);

          const rendered = await renderCampaignGraphicToPngAsync({
            workspaceId: release.workspaceId,
            releaseId: release.id,
            template: tpl,
            headline: slideHeadline,
            subline: slideSubline,
            artistName,
            releaseTitle: release.title,
            releaseDate: release.releaseDate,
            genre,
            offsetLabel: `${offsetLabel} · Slide ${sd.slideNum}/3`,
            primaryColor: dnaReadiness.primaryColor,
            secondaryColor: dnaReadiness.secondaryColor,
            accentColor: dnaReadiness.accentColor,
            versionNumber: sd.slideNum,
            coverPath: verifiedCoverPath,
            styleSignature: dnaReadiness.styleSignature,
          });

          const copyResult = buildDeterministicCaptionAndHashtags({
            template: tpl,
            release,
            artistName,
            genre,
            smartLinkUrl: stageSmartLinkUrl,
            headline: slideHeadline,
            subline: slideSubline,
            lyricExcerpt,
            sonicDirection: artistDNA?.soundDescription,
          });

          const qc = runDeliverableQc({
            template: tpl,
            release,
            caption: `${copyResult.caption} (Slide ${sd.slideNum}/3)`,
            cta: copyResult.cta,
            visualPreviewUrl: rendered.url,
            visualWidth: rendered.width,
            visualHeight: rendered.height,
            avoidTerms: dnaReadiness.avoidTerms,
          });

          deliverables.push({
            key: `${tpl.key}_slide_${sd.slideNum}`,
            templateId: `${tpl.id}_s${sd.slideNum}`,
            templateVersion: tpl.version,
            title: `${tpl.title} (${sd.titleMod})`,
            stage: tpl.stage,
            stageLabel: tpl.stageLabel,
            dayOffset: tpl.dayOffset,
            offsetLabel: `${offsetLabel} (Slide ${sd.slideNum}/3)`,
            scheduledDate,
            category: tpl.category,
            deliverableKind: tpl.deliverableKind,
            purpose: `${tpl.purpose} — Slide ${sd.slideNum} of 3.`,
            executionMode: tpl.executionMode,
            deliveryNature: tpl.deliveryNature,
            provenanceLabel: "Individually Downloadable Carousel Slide Master",
            compositionFamilyId: tpl.compositionFamilyId,
            primaryDimensions: tpl.primaryDimensions,
            platformVariants: tpl.platformVariants,
            carouselSlide: {
              slideIndex: sd.slideNum,
              totalSlides: 3,
              slideRole: sd.slideRole,
              chapterTitle: sd.headlineSub,
            },
            headline: slideHeadline,
            subline: slideSubline,
            caption: `${copyResult.caption} [Slide ${sd.slideNum} of 3]`,
            hashtags: copyResult.hashtags,
            cta: copyResult.cta,
            smartLinkUrl: stageSmartLinkUrl,
            visualPreviewUrl: rendered.url,
            visualPreviewWidth: rendered.width,
            visualPreviewHeight: rendered.height,
            visualPreviewSha256: rendered.sha256,
            visualPreviewSizeBytes: rendered.sizeBytes,
            exportFormats: tpl.exportSpecs.formats,
            qcPassed: qc.qcPassed,
            qcChecks: qc.qcChecks,
            approvalStatus: "pending_approval",
            versionNumber: 1,
            internalQcNotes: [
              `Renderer: ${rendered.rendererUsed}`,
              `Carousel Slide: ${sd.slideNum} of 3`,
              `Cover art composited: ${verifiedCoverPath ? "yes" : "no"}`,
            ],
            internalPrompt: `CarouselTemplate=${tpl.id}; Slide=${sd.slideNum}/3`,
            generationModel: "deterministic_engine_v2",
            aiMetadata: { aiAssisted: false as boolean, fallbackUsed: true as boolean },
            artistStatus: "not_started",
          });
        }
        continue;
      }

      const headline = cleanGraphicText(
        interpolateTemplateText(tpl.copyStructure.headlineTemplate, tokens),
        110
      );
      const subline = cleanGraphicText(
        interpolateTemplateText(tpl.copyStructure.sublineTemplate, tokens),
        140
      );

      const rendered = await renderCampaignGraphicToPngAsync({
        workspaceId: release.workspaceId,
        releaseId: release.id,
        template: tpl,
        headline,
        subline,
        artistName,
        releaseTitle: release.title,
        releaseDate: release.releaseDate,
        genre,
        offsetLabel,
        primaryColor: dnaReadiness.primaryColor,
        secondaryColor: dnaReadiness.secondaryColor,
        accentColor: dnaReadiness.accentColor,
        versionNumber: 1,
        coverPath: verifiedCoverPath,
        styleSignature: dnaReadiness.styleSignature,
      });

      const aiHookOverride = aiCopy.headlineHooks?.[tpl.key];
      const copyResult = buildDeterministicCaptionAndHashtags({
        template: tpl,
        release,
        artistName,
        genre,
        smartLinkUrl: stageSmartLinkUrl,
        headline: aiHookOverride ? `${headline} (${String(aiHookOverride).slice(0, 72)})` : headline,
        subline,
        lyricExcerpt,
        sonicDirection: artistDNA?.soundDescription,
      });

      const qc = runDeliverableQc({
        template: tpl,
        release,
        caption: copyResult.caption,
        cta: copyResult.cta,
        visualPreviewUrl: rendered.url,
        visualWidth: rendered.width,
        visualHeight: rendered.height,
        avoidTerms: dnaReadiness.avoidTerms,
      });

      const storyboard = tpl.storyboardTemplate
        ? {
            durationSeconds: tpl.storyboardTemplate.durationSeconds,
            hookWindow: tpl.storyboardTemplate.hookWindow,
            shots: tpl.storyboardTemplate.shots.map((shot) => ({
              ...shot,
              textOverlay: interpolateTemplateText(shot.textOverlay, tokens),
            })),
          }
        : undefined;

      const formats: Array<"png" | "txt" | "json" | "mp4"> = [...tpl.exportSpecs.formats];
      let videoStatus: CampaignDeliverableRecord["videoStatus"];
      let videoHasAudio: boolean | undefined;
      let videoPreviewUrl: string | undefined;

      if (tpl.deliverableKind === "storyboard") {
        const videoEligibility = resolveStoryboardVideoEligibility(release);
        if (verifiedCoverPath && videoEligibility.rightsCleared && videoEligibility.audioPath && isFfmpegAvailable()) {
          const vidRes = renderVideoDeliverableMp4({
            workspaceId: release.workspaceId,
            releaseId: release.id,
            deliverableKey: tpl.key,
            coverPath: verifiedCoverPath,
            audioPath: videoEligibility.audioPath,
            durationSeconds: Math.min(6, tpl.storyboardTemplate?.durationSeconds || 6),
          });
          if (vidRes.success && vidRes.publicUrl) {
            videoStatus = "rendered_mp4";
            videoHasAudio = true;
            videoPreviewUrl = vidRes.publicUrl;
            if (!formats.includes("mp4")) formats.push("mp4");
          } else {
            videoStatus = "storyboard_only";
            videoHasAudio = false;
          }
        } else {
          videoStatus = "storyboard_only";
          videoHasAudio = false;
        }
      }

      const provenanceLabel =
        tpl.deliveryNature === "storyboard_and_visual_frame"
          ? videoStatus === "rendered_mp4"
            ? "Rendered MP4 Video + Storyboard Pack"
            : "Storyboard & Visual Frame Pack (FFmpeg MP4 Video Pathway Enabled)"
          : tpl.executionMode === "ai_image_or_copy" && aiCopy.aiUsed
          ? "AI-Assisted Concept + Deterministic Render"
          : "Deterministic Template Master Render";

      deliverables.push({
        key: tpl.key,
        templateId: tpl.id,
        templateVersion: tpl.version,
        title: tpl.title,
        stage: tpl.stage,
        stageLabel: tpl.stageLabel,
        dayOffset: tpl.dayOffset,
        offsetLabel,
        scheduledDate,
        category: tpl.category,
        deliverableKind: tpl.deliverableKind,
        purpose: tpl.purpose,
        executionMode: tpl.executionMode,
        deliveryNature: tpl.deliveryNature,
        provenanceLabel,
        compositionFamilyId: tpl.compositionFamilyId,
        primaryDimensions: tpl.primaryDimensions,
        platformVariants: tpl.platformVariants,
        headline,
        subline,
        caption: copyResult.caption,
        hashtags: copyResult.hashtags,
        cta: copyResult.cta,
        smartLinkUrl: stageSmartLinkUrl,
        visualPreviewUrl: rendered.url,
        visualPreviewWidth: rendered.width,
        visualPreviewHeight: rendered.height,
        visualPreviewSha256: rendered.sha256,
        visualPreviewSizeBytes: rendered.sizeBytes,
        storyboard,
        videoStatus,
        videoHasAudio,
        videoPreviewUrl,
        exportFormats: formats,
        qcPassed: qc.qcPassed,
        qcChecks: qc.qcChecks,
        approvalStatus: "pending_approval",
        versionNumber: 1,
        internalQcNotes: [
          `Renderer: ${rendered.rendererUsed}`,
          `Cover art composited: ${verifiedCoverPath ? "yes" : "no"}`,
          `Uniqueness score benchmark: ${uniquenessScore}`,
        ],
        internalPrompt: `Template=${tpl.id}@${tpl.version}; Family=${tpl.compositionFamilyId}; Genre=${genre}`,
        generationModel: aiCopy.aiUsed ? aiCopy.modelUsed : "deterministic_engine_v2",
        aiMetadata: {
          aiAssisted: tpl.executionMode === "ai_image_or_copy" && aiCopy.aiUsed,
          fallbackUsed: !aiCopy.aiUsed,
          note: aiCopy.note,
        },
        artistStatus: "not_started",
      });
    }

    // Apply timezone-aware non-repetitive rollout scheduler and platform-specific captions
    const scheduleSuggestions = buildRolloutSchedule(
      deliverables,
      release.releaseDate,
      (artistDNA as any)?.timezone
    );
    const scheduleMap = new Map(scheduleSuggestions.map((s) => [s.key, s]));
    for (const deliv of deliverables) {
      const slot = scheduleMap.get(deliv.key);
      if (slot) {
        deliv.scheduledDate = slot.scheduledDate;
        deliv.suggestedTimeLocal = slot.suggestedTimeLocal;
        deliv.suggestedWindowLabel = slot.suggestedWindowLabel;
        deliv.timezone = slot.timezone;
      }
      const captionPack = formatPlatformCaptionPack({
        deliverableTitle: deliv.title,
        stage: deliv.stage,
        baseCaption: deliv.caption,
        baseHashtags: deliv.hashtags,
        baseCta: deliv.cta,
        releaseTitle: release.title,
        artistName,
        genre,
        releaseDate: release.releaseDate,
        songStory: release.songStory,
        artistLocation: (artistDNA as any)?.location,
        canonicalLinks: resolveCanonicalReleaseLinks(release, deliv.stage),
      });
      deliv.platformCaptions = captionPack.platformCaptions;
      if (deliv.hashtags.length === 0) deliv.hashtags = captionPack.hashtags;
    }

    const verifiedArtistPhotoPath = resolveVerifiedArtistPhotoPath(
      release.workspaceId,
      artistDNA,
      release
    );
    const initialPromoDetails = extractPromoDetailsFromContext(
      release.workspaceId,
      release,
      artistDNA,
      existingPkg?.promoPack?.promoDetails
    );
    const promoPack = await buildPromoPackForReleaseAsync({
      release,
      artistDNA,
      artistName,
      genre,
      verifiedCoverPath,
      verifiedArtistPhotoPath,
      primaryColor: dnaReadiness.primaryColor,
      secondaryColor: dnaReadiness.secondaryColor,
      accentColor: dnaReadiness.accentColor,
      bgHex: dnaReadiness.bgHex,
      styleSignature: dnaReadiness.styleSignature,
      details: initialPromoDetails,
      existingPromoPack: existingPkg?.promoPack,
      actor: params.actor,
    });

    const sortedDates = deliverables.map((d) => d.scheduledDate).sort();
    const minOffset = Math.min(...deliverables.map((d) => d.dayOffset));
    const maxOffset = Math.max(...deliverables.map((d) => d.dayOffset));

    const pkg: ReleaseCampaignPackageRecord = recomputePackageSummary({
      id: existingPkg?.id || `camp_pkg_${crypto.randomUUID().slice(0, 8)}`,
      releaseId: release.id,
      workspaceId: release.workspaceId,
      releaseTitle: release.title,
      artistName,
      releaseDate: release.releaseDate,
      templateLibraryVersion: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
      status: "pending_founder_review",
      executionRunId: run.id,
      campaignSpanDays: maxOffset - minOffset,
      earliestScheduledDate: sortedDates[0] || release.releaseDate,
      latestScheduledDate: sortedDates[sortedDates.length - 1] || release.releaseDate,
      coverAnchored: Boolean(verifiedCoverPath),
      dnaCompletenessScore: dnaReadiness.dnaCompletenessScore,
      missingDnaFields: dnaReadiness.missingDnaFields,
      honestReadinessNotes: dnaReadiness.honestReadinessNotes,
      contextBrief: {
        summary: `${release.title} (${release.releaseType}) by ${artistName} · ${genre} · ${maxOffset - minOffset}-day rollout (${deliverables.length} deliverables) + ${promoPack.posts.length}-post 1080×1080 Artist Promo Pack.`,
        sonicDirection: artistDNA?.soundDescription || `${genre} contemporary sound profile`,
        visualPalette: [
          dnaReadiness.primaryColor,
          dnaReadiness.secondaryColor,
          dnaReadiness.accentColor,
          dnaReadiness.bgHex,
        ],
        compositionDirection: recommendedCompositionName,
        memorySignalsUsed: retrieval.memories.slice(0, 5).map((m) => m.title || m.content.slice(0, 48)),
        styleArchetypeId: dnaReadiness.styleSignature.archetypeId,
        styleArchetypeName: dnaReadiness.styleSignature.archetypeName,
        styleSeedTag: dnaReadiness.styleSignature.seedTag,
        styleMotif: dnaReadiness.styleSignature.motif,
        styleSignature: dnaReadiness.styleSignature,
      },
      stageBreakdown: [],
      deliverables,
      promoPack,
      qcSummary: {
        totalDeliverables: deliverables.length,
        qcPassedCount: 0,
        approvedCount: 0,
        pendingApprovalCount: deliverables.length,
        adjustmentRequestedCount: 0,
      },
      aiProvenance: {
        aiConfigured: isGeminiConfigured(),
        aiUsed: aiCopy.aiUsed,
        fallbackUsed: aiCopy.fallbackUsed,
        modelUsed: aiCopy.modelUsed,
        summary: aiCopy.aiUsed
          ? `Gemini (${aiCopy.modelUsed}) enriched campaign narrative hooks; deterministic render engine assembled ${deliverables.length} multi-platform master graphics + 10-post 1080×1080 Promo Pack.`
          : `Deterministic Production Engine rendered all ${deliverables.length} PNG graphics, 10-post 1080×1080 Artist Promo Pack, storyboard packs, and structured captions cleanly from Artist DNA & Release metadata.`,
      },
      requestedAt: now,
      requestedByUserId: params.actor.id,
      requestedByName: params.actor.name,
      createdAt: existingPkg?.createdAt || now,
      updatedAt: now,
    });

    db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);

    run = db.updateBrainExecutionRun(run.id, {
      status: "completed",
      currentStage: "review_ready",
      completedAt: new Date().toISOString(),
      outputArtifact: {
        brief: pkg.contextBrief.summary,
        contextDigest: `DNA ${pkg.dnaCompletenessScore}% | ${pkg.deliverables.length} deliverables | Template v${CAMPAIGN_TEMPLATE_LIBRARY_VERSION}`,
        compositionFamilyId: deliverables[0]?.compositionFamilyId || "minimal_architectural",
        compositionFamilyName: recommendedCompositionName,
        aspectRatio: deliverables[0]?.primaryDimensions?.aspectRatio || "1:1",
        executionMode: aiCopy.aiUsed ? "ai_image_or_copy" : "deterministic_render",
        checklist: [
          `Campaign Package ID: ${pkg.id}`,
          `Template Library v${CAMPAIGN_TEMPLATE_LIBRARY_VERSION}`,
          `Deliverables assembled: ${pkg.deliverables.length}`,
          `QC Passed: ${pkg.qcSummary.qcPassedCount}/${pkg.deliverables.length}`,
        ],
      },
      stageLogs: [
        ...(run.stageLogs || []),
        {
          stage: "asset_execution",
          status: "completed",
          summary: `Rendered ${deliverables.length} campaign PNG previews & briefs (${pkg.campaignSpanDays}-day span).`,
          at: new Date().toISOString(),
        },
        {
          stage: "internal_qc",
          status: "completed",
          summary: `QC passed ${pkg.qcSummary.qcPassedCount}/${pkg.deliverables.length} deliverables.`,
          at: new Date().toISOString(),
        },
        {
          stage: "review_ready",
          status: "completed",
          summary: "Campaign package assembled and awaiting Founder Approval in Production Center.",
          at: new Date().toISOString(),
        },
      ],
    });

    let finalPkg: ReleaseCampaignPackageRecord = pkg;
    if (params.autoApprove) {
      approveAllCampaignDeliverables({
        releaseId: release.id,
        resolveAdjustments: true,
        actor: params.actor,
      });
      const delivered = deliverCampaignPackageToArtist({
        releaseId: release.id,
        actor: params.actor,
      });
      finalPkg = delivered.campaignPackage;
      run = db.getBrainExecutionRunById(run.id) || run;
    }

    return { campaignPackage: finalPkg, run, reused: false };
  } catch (err: any) {
    const failAt = new Date().toISOString();
    const message = err?.message || "Campaign storage or rendering failed";
    db.updateBrainExecutionRun(run.id, {
      status: "failed",
      currentStage: "asset_execution",
      failedStage: "asset_execution",
      errorMessage: message,
      failureHistory: [
        ...(run.failureHistory || []),
        {
          attempt: run.attemptCount,
          stage: "asset_execution",
          error: message,
          at: failAt,
        },
      ],
      stageLogs: [
        ...(run.stageLogs || []),
        {
          stage: "asset_execution",
          status: "failed",
          summary: `Asset rendering/storage failed cleanly: ${message}`,
          at: failAt,
        },
      ],
    });
    const outErr: any = new Error(`Campaign assembly failed safely (${message}); retryable after storage recovery.`);
    outErr.statusCode = err?.statusCode || 503;
    outErr.runId = run.id;
    throw outErr;
  }
}

export async function reviewCampaignDeliverable(params: {
  releaseId: string;
  deliverableKey: string;
  action: "approve" | "request_adjustment" | "regenerate";
  note?: string;
  directionOverride?: string;
  actor: { id: string; name: string; role: string };
}): Promise<ReleaseCampaignPackageRecord> {
  const release = db.getReleaseByIdGlobal(params.releaseId);
  if (!release || !release.campaignPackage) {
    const err: any = new Error("Campaign package not found for this release");
    err.statusCode = 404;
    throw err;
  }

  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  const idx = pkg.deliverables.findIndex((d) => d.key === params.deliverableKey);
  if (idx === -1) {
    const err: any = new Error(`Campaign deliverable "${params.deliverableKey}" not found`);
    err.statusCode = 404;
    throw err;
  }

  const target = { ...pkg.deliverables[idx] };
  const now = new Date().toISOString();

  if (params.action === "approve") {
    target.approvalStatus = "approved";
    target.adjustmentReason = undefined;
    target.reviewedAt = now;
    target.reviewedByName = params.actor.name;
    target.founderActorId = params.actor.id;
    if (params.note) target.internalFounderNote = params.note.trim().slice(0, 600);
  } else if (params.action === "request_adjustment") {
    const reason = (params.note || params.directionOverride || "").trim();
    if (!reason) {
      const err: any = new Error("Adjustment reason is required when requesting an adjustment");
      err.statusCode = 400;
      throw err;
    }
    target.approvalStatus = "adjustment_requested";
    target.adjustmentReason = reason.slice(0, 600);
    target.reviewedAt = now;
    target.reviewedByName = params.actor.name;
    target.founderActorId = params.actor.id;
    // Revert delivered lock if founder re-opens an adjustment prior to final re-delivery
    if (pkg.status === "delivered") {
      pkg.status = "changes_requested";
    }
  } else if (params.action === "regenerate") {
    const tpl = getCampaignTemplateByKey(target.key);
    if (!tpl) {
      const err: any = new Error("Deliverable template definition missing");
      err.statusCode = 500;
      throw err;
    }
    const artistDNA = db.getArtistDNA(release.workspaceId);
    const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl);
    const dnaReadiness = evaluateDnaReadiness(release, artistDNA, verifiedCoverPath);
    const nextVersion = (target.versionNumber || 1) + 1;
    const guidance = (params.directionOverride || params.note || target.adjustmentReason || "").trim();
    const lyricExcerpt = extractRealLyricExcerpt(release);
    const stageSmartLinkUrl = resolveSmartLink(release, tpl.stage);

    const tokens = {
      releaseTitle: release.title,
      artistName: pkg.artistName,
      releaseType: release.releaseType || "Single",
      releaseDate: release.releaseDate,
      genre: release.genre || artistDNA?.genre || "Contemporary",
      lyricExcerpt,
    };
    const headline = target.carouselSlide?.chapterTitle
      ? cleanGraphicText(`${release.title} — ${target.carouselSlide.chapterTitle}`, 110)
      : cleanGraphicText(
          interpolateTemplateText(tpl.copyStructure.headlineTemplate, tokens),
          110
        );
    const subline = guidance
      ? cleanGraphicText(
          target.carouselSlide
            ? `Chapter ${target.carouselSlide.slideIndex}/3 · ${guidance}`
            : `${guidance} · ${interpolateTemplateText(tpl.copyStructure.sublineTemplate, tokens)}`,
          140
        )
      : cleanGraphicText(interpolateTemplateText(tpl.copyStructure.sublineTemplate, tokens), 140);

    const rendered = await renderCampaignGraphicToPngAsync({
      workspaceId: release.workspaceId,
      releaseId: release.id,
      template: tpl,
      headline,
      subline,
      artistName: pkg.artistName,
      releaseTitle: release.title,
      releaseDate: release.releaseDate,
      genre: tokens.genre,
      offsetLabel: target.offsetLabel,
      primaryColor: dnaReadiness.primaryColor,
      secondaryColor: dnaReadiness.secondaryColor,
      accentColor: dnaReadiness.accentColor,
      versionNumber: nextVersion,
      coverPath: verifiedCoverPath,
      styleSignature: dnaReadiness.styleSignature,
    });

    const copyResult = buildDeterministicCaptionAndHashtags({
      template: tpl,
      release,
      artistName: pkg.artistName,
      genre: tokens.genre,
      smartLinkUrl: stageSmartLinkUrl,
      headline,
      subline,
      lyricExcerpt,
      sonicDirection: artistDNA?.soundDescription,
      directionOverride: guidance,
    });

    const qc = runDeliverableQc({
      template: tpl,
      release,
      caption: copyResult.caption,
      cta: copyResult.cta,
      visualPreviewUrl: rendered.url,
      visualWidth: rendered.width,
      visualHeight: rendered.height,
      avoidTerms: dnaReadiness.avoidTerms,
    });

    if (tpl.deliverableKind === "storyboard") {
      const videoEligibility = resolveStoryboardVideoEligibility(release);
      if (verifiedCoverPath && videoEligibility.rightsCleared && videoEligibility.audioPath && isFfmpegAvailable()) {
        const vidRes = renderVideoDeliverableMp4({
          workspaceId: release.workspaceId,
          releaseId: release.id,
          deliverableKey: target.key,
          coverPath: verifiedCoverPath,
          audioPath: videoEligibility.audioPath,
          durationSeconds: Math.min(6, tpl.storyboardTemplate?.durationSeconds || 6),
        });
        if (vidRes.success && vidRes.publicUrl) {
          target.videoStatus = "rendered_mp4";
          target.videoHasAudio = true;
          target.videoPreviewUrl = vidRes.publicUrl;
          target.exportFormats = Array.from(new Set([...(target.exportFormats || tpl.exportSpecs.formats), "mp4"]));
        } else {
          target.videoStatus = "storyboard_only";
          target.videoHasAudio = false;
          target.videoPreviewUrl = undefined;
          target.exportFormats = (target.exportFormats || tpl.exportSpecs.formats).filter((f) => f !== "mp4");
        }
      } else {
        target.videoStatus = "storyboard_only";
        target.videoHasAudio = false;
        target.videoPreviewUrl = undefined;
        target.exportFormats = (target.exportFormats || tpl.exportSpecs.formats).filter((f) => f !== "mp4");
      }
    }

    target.versionNumber = nextVersion;
    target.headline = headline;
    target.subline = subline;
    target.caption = copyResult.caption;
    target.hashtags = copyResult.hashtags;
    target.smartLinkUrl = stageSmartLinkUrl;
    target.platformCaptions = formatPlatformCaptionPack({
      deliverableTitle: target.title,
      stage: target.stage,
      baseCaption: copyResult.caption,
      baseHashtags: copyResult.hashtags,
      baseCta: copyResult.cta,
      releaseTitle: release.title,
      artistName: pkg.artistName,
      genre: tokens.genre,
      releaseDate: release.releaseDate,
      songStory: release.songStory,
      artistLocation: (artistDNA as any)?.location,
      canonicalLinks: resolveCanonicalReleaseLinks(release, target.stage),
    }).platformCaptions;
    target.visualPreviewUrl = rendered.url;
    target.visualPreviewWidth = rendered.width;
    target.visualPreviewHeight = rendered.height;
    target.visualPreviewSha256 = rendered.sha256;
    target.visualPreviewSizeBytes = rendered.sizeBytes;
    target.qcPassed = qc.qcPassed;
    target.qcChecks = qc.qcChecks;
    target.approvalStatus = "pending_approval";
    target.adjustmentReason = undefined;
    target.reviewedAt = now;
    target.reviewedByName = params.actor.name;
    target.founderActorId = params.actor.id;
    target.internalQcNotes = [
      `Renderer: ${rendered.rendererUsed}`,
      `Cover art composited: ${verifiedCoverPath ? "yes" : "no"}`,
    ];
    target.internalFounderNote = guidance ? `Regenerated (${guidance})` : "Regenerated cleanly";
    if (pkg.status === "delivered") {
      pkg.status = "pending_founder_review";
    }
  }

  pkg.deliverables[idx] = target;
  recomputePackageSummary(pkg);
  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);
  return pkg;
}

export function approveAllCampaignDeliverables(params: {
  releaseId: string;
  actor: { id: string; name: string; role: string };
  resolveAdjustments?: boolean;
}): {
  campaignPackage: ReleaseCampaignPackageRecord;
  approvedNowCount: number;
  remainingBlockedCount: number;
} {
  const release = db.getReleaseByIdGlobal(params.releaseId);
  if (!release || !release.campaignPackage) {
    const err: any = new Error("Campaign package not found");
    err.statusCode = 404;
    throw err;
  }

  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  const now = new Date().toISOString();
  let approvedNowCount = 0;

  pkg.deliverables = pkg.deliverables.map((d) => {
    if (d.approvalStatus === "approved") return d;
    if (d.approvalStatus === "adjustment_requested" && !params.resolveAdjustments) {
      return d;
    }
    approvedNowCount += 1;
    return {
      ...d,
      approvalStatus: "approved",
      adjustmentReason: undefined,
      reviewedAt: now,
      reviewedByName: params.actor.name,
      founderActorId: params.actor.id,
    };
  });

  if (pkg.promoPack) {
    pkg.promoPack.posts = pkg.promoPack.posts.map((p) => {
      if (p.approvalStatus === "approved") return p;
      if (p.approvalStatus === "adjustment_requested" && !params.resolveAdjustments) {
        return p;
      }
      return {
        ...p,
        approvalStatus: "approved",
        adjustmentReason: undefined,
        reviewedAt: now,
        reviewedByName: params.actor.name,
        founderActorId: params.actor.id,
      };
    });
  }

  const allDeliverablesApproved = pkg.deliverables.every((d) => d.approvalStatus === "approved");
  const allPromoApproved = !pkg.promoPack || pkg.promoPack.posts.every((p) => p.approvalStatus === "approved");
  if (allDeliverablesApproved && allPromoApproved) {
    pkg.approvedAt = now;
    pkg.approvedByName = params.actor.name;
  }

  recomputePackageSummary(pkg);
  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);
  const remainingBlockedCount =
    pkg.deliverables.filter((d) => d.approvalStatus !== "approved").length +
    (pkg.promoPack ? pkg.promoPack.posts.filter((p) => p.approvalStatus !== "approved").length : 0);

  return {
    campaignPackage: pkg,
    approvedNowCount,
    remainingBlockedCount,
  };
}

function mapPlatformToContentPlatform(platform: CampaignPlatformVariantSpec["platform"]): ContentPlatform {
  switch (platform) {
    case "Instagram":
      return "instagram";
    case "TikTok":
      return "tiktok";
    case "YouTube":
      return "youtube";
    case "Spotify":
    case "Apple Music":
      return "spotify";
    case "X":
      return "twitter";
    default:
      return "other";
  }
}

export function deliverCampaignPackageToArtist(params: {
  releaseId: string;
  actor: { id: string; name: string; role: string };
}): {
  campaignPackage: ReleaseCampaignPackageRecord;
  createdAssetIds: string[];
  createdContentItemIds: string[];
} {
  const release = db.getReleaseByIdGlobal(params.releaseId);
  if (!release || !release.campaignPackage) {
    const err: any = new Error("Campaign package not found");
    err.statusCode = 404;
    throw err;
  }

  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  const unapproved = pkg.deliverables.filter((d) => d.approvalStatus !== "approved");
  if (unapproved.length > 0) {
    const err: any = new Error(
      `Founder approval required before delivery: ${unapproved.length} deliverable(s) still require approval or adjustment resolution (${unapproved
        .slice(0, 4)
        .map((d) => d.title)
        .join(", ")}).`
    );
    err.statusCode = 409;
    err.code = "FOUNDER_APPROVAL_REQUIRED";
    err.blockingKeys = unapproved.map((d) => d.key);
    throw err;
  }

  const unapprovedPromo = pkg.promoPack
    ? pkg.promoPack.posts.filter((p) => p.approvalStatus !== "approved")
    : [];
  if (unapprovedPromo.length > 0) {
    const err: any = new Error(
      `Founder approval required before delivery: ${unapprovedPromo.length} 10-Post Promo Pack item(s) still require approval or adjustment resolution (${unapprovedPromo
        .slice(0, 4)
        .map((p) => p.title)
        .join(", ")}).`
    );
    err.statusCode = 409;
    err.code = "PROMO_PACK_APPROVAL_REQUIRED";
    err.blockingKeys = unapprovedPromo.map((p) => p.key);
    throw err;
  }

  const existingAssets = db.getAssets(release.workspaceId);
  const existingContent = db.getContentItems(release.workspaceId);
  const createdAssetIds: string[] = [];
  const createdContentItemIds: string[] = [];

  pkg.deliverables = pkg.deliverables.map((deliv) => {
    const next = { ...deliv };

    // 1. Library Asset (idempotent per deliverable key + versionNumber)
    const matchingAsset = existingAssets.find(
      (a) =>
        a.releaseId === release.id &&
        a.metadata?.source === "release_campaign_package" &&
        a.metadata?.deliverableKey === deliv.key &&
        Number(a.metadata?.versionNumber || 1) === deliv.versionNumber
    );
    if (matchingAsset) {
      next.deliveredAssetId = matchingAsset.id;
    } else {
      const createdAsset = db.createAsset(release.workspaceId, {
        name: `${release.title} — ${deliv.title} (v${deliv.versionNumber})`,
        category: deliv.key === "cover_art_direction" ? "artwork" : "image",
        url: deliv.visualPreviewUrl,
        size: deliv.visualPreviewSizeBytes || 4096,
        dimensions: `${deliv.visualPreviewWidth}×${deliv.visualPreviewHeight}`,
        mimeType: "image/png",
        fileExtension: "png",
        tags: [
          "campaign-kit",
          deliv.stage,
          deliv.offsetLabel.toLowerCase(),
          deliv.deliveryNature,
        ],
        releaseId: release.id,
        assetKind: "deliverable",
        visibility: "workspace_shared",
        metadata: {
          source: "release_campaign_package",
          releaseId: release.id,
          deliverableKey: deliv.key,
          versionNumber: deliv.versionNumber,
          provenanceLabel: deliv.provenanceLabel,
          compositionFamilyId: deliv.compositionFamilyId,
        },
      });
      next.deliveredAssetId = createdAsset.id;
      createdAssetIds.push(createdAsset.id);
    }

    // 2. Scheduled Content Calendar Item (idempotent per deliverable key)
    const campaignPromptKey = `release_campaign_package:${release.id}:${deliv.key}`;
    const matchingContent = existingContent.find(
      (c) =>
        c.releaseId === release.id &&
        c.aiMetadata?.promptUsed === campaignPromptKey
    );
    if (matchingContent) {
      next.deliveredContentItemId = matchingContent.id;
    } else {
      const primaryPlatform = mapPlatformToContentPlatform(
        deliv.platformVariants[0]?.platform || "Instagram"
      );
      const calendarStage: "pre-release" | "launch" | "post-release" | "sprint" | "evergreen" =
        deliv.stage === "pre_release"
          ? "pre-release"
          : deliv.stage === "release_day"
          ? "launch"
          : deliv.stage === "post_release"
          ? "post-release"
          : "sprint";
      const hashtagLine = deliv.hashtags.length > 0 ? `\n\n${deliv.hashtags.join(" ")}` : "";
      const createdContent = db.createContentItem(release.workspaceId, {
        title: `${deliv.offsetLabel} · ${deliv.title}`,
        platform: primaryPlatform,
        platformFormat: deliv.platformVariants[0]?.placement || deliv.primaryDimensions.label,
        contentType: deliv.deliverableKind === "storyboard" ? "Reel / Storyboard" : deliv.category,
        concept: deliv.purpose,
        captionHook: deliv.headline,
        hook: deliv.headline,
        copy: `${deliv.caption}${hashtagLine}`,
        caption: `${deliv.caption}${hashtagLine}`,
        cta: deliv.cta,
        assetIds: next.deliveredAssetId ? [next.deliveredAssetId] : [],
        releaseId: release.id,
        releaseTitle: release.title,
        scheduledDate: deliv.scheduledDate,
        status: "scheduled",
        priority: deliv.stage === "release_day" ? "HIGH" : "MEDIUM",
        notes: `${deliv.stageLabel} (${deliv.offsetLabel}) · ${deliv.provenanceLabel} · Smart link: ${deliv.smartLinkUrl}`,
        aiMetadata: {
          generatedByBrain: true,
          promptUsed: campaignPromptKey,
          stage: calendarStage,
          suggestedReason: `${deliv.stageLabel} (${deliv.offsetLabel}) · ${deliv.provenanceLabel}`,
        },
      });
      next.deliveredContentItemId = createdContent.id;
      createdContentItemIds.push(createdContent.id);
    }

    return next;
  });

  // Provision Library Assets for delivered 10-Post 1080x1080 Promo Pack items (tracked separately from rollout createdAssetIds)
  if (pkg.promoPack) {
    const promoPackAssetIds: string[] = [];
    pkg.promoPack.posts = pkg.promoPack.posts.map((post) => {
      const nextPost = { ...post };
      const existingPromoAsset = existingAssets.find(
        (a) =>
          a.releaseId === release.id &&
          a.metadata?.source === "release_promo_pack" &&
          a.metadata?.promoPostKey === post.key &&
          Number(a.metadata?.versionNumber || 1) === post.versionNumber
      );
      if (existingPromoAsset) {
        nextPost.deliveredAssetId = existingPromoAsset.id;
      } else {
        const createdPromoAsset = db.createAsset(release.workspaceId, {
          name: `${release.title} — Promo ${String(post.index).padStart(2, "0")}: ${post.title} (v${post.versionNumber})`,
          category: "image",
          url: post.visualPreviewUrl,
          size: post.visualPreviewSizeBytes || 4096,
          dimensions: "1080×1080",
          mimeType: "image/png",
          fileExtension: "png",
          tags: ["promo-pack", "1080x1080", post.key],
          releaseId: release.id,
          assetKind: "deliverable",
          visibility: "workspace_shared",
          metadata: {
            source: "release_promo_pack",
            releaseId: release.id,
            promoPostKey: post.key,
            versionNumber: post.versionNumber,
            compositionDirection: post.compositionDirection,
          },
        });
        nextPost.deliveredAssetId = createdPromoAsset.id;
        promoPackAssetIds.push(createdPromoAsset.id);
      }
      return nextPost;
    });
    pkg.promoPack.promoPackAssetIds = Array.from(
      new Set([...(pkg.promoPack.promoPackAssetIds || []), ...promoPackAssetIds])
    );
  }

  const now = new Date().toISOString();
  pkg.status = "delivered";
  pkg.approvedAt = pkg.approvedAt || now;
  pkg.approvedByName = pkg.approvedByName || params.actor.name;
  pkg.deliveredAt = now;
  pkg.deliveredByName = params.actor.name;
  recomputePackageSummary(pkg);

  for (const d of pkg.deliverables) {
    if (d.visualPreviewUrl) {
      promoteCampaignMediaRetention(d.visualPreviewUrl, "delivered");
    }
  }
  if (pkg.promoPack) {
    if (pkg.promoPack.contactSheetUrl) {
      promoteCampaignMediaRetention(pkg.promoPack.contactSheetUrl, "delivered");
    }
    for (const p of pkg.promoPack.posts) {
      if (p.visualPreviewUrl) {
        promoteCampaignMediaRetention(p.visualPreviewUrl, "delivered");
      }
    }
  }

  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);

  if (pkg.executionRunId) {
    const run = db.getBrainExecutionRunById(pkg.executionRunId);
    if (run) {
      db.updateBrainExecutionRun(run.id, {
        currentStage: "delivered",
        stageLogs: [
          ...(run.stageLogs || []),
          {
            stage: "delivered",
            status: "completed",
            summary: `Founder (${params.actor.name}) approved and delivered ${pkg.deliverables.length} campaign assets to Artist Workspace.`,
            at: now,
          },
        ],
      });
    }
  }

  db.addNotification(
    release.workspaceId,
    `30-Day Release Campaign Kit Delivered: ${release.title}`,
    `${pkg.deliverables.length} founder-approved promotional assets, copy packs, and calendar posts (${pkg.earliestScheduledDate} to ${pkg.latestScheduledDate}) are ready in your Release Campaign Kit.`,
    "success",
    `/creative-department?releaseId=${encodeURIComponent(release.id)}`
  );

  db.logActivity(
    release.workspaceId,
    params.actor.id,
    params.actor.name,
    "DELIVER_RELEASE_CAMPAIGN_PACKAGE",
    "release",
    release.id,
    `Delivered ${pkg.deliverables.length}-item campaign package (${createdAssetIds.length} new assets, ${createdContentItemIds.length} calendar items)`
  );

  return {
    campaignPackage: pkg,
    createdAssetIds,
    createdContentItemIds,
  };
}

function projectDeliverableForArtist(d: CampaignDeliverableRecord) {
  return {
    key: d.key,
    templateId: d.templateId,
    templateVersion: d.templateVersion,
    title: d.title,
    stage: d.stage,
    stageLabel: d.stageLabel,
    dayOffset: d.dayOffset,
    offsetLabel: d.offsetLabel,
    scheduledDate: d.scheduledDate,
    suggestedTimeLocal: d.suggestedTimeLocal,
    suggestedWindowLabel: d.suggestedWindowLabel,
    timezone: d.timezone,
    category: d.category,
    deliverableKind: d.deliverableKind,
    purpose: d.purpose,
    executionMode: d.executionMode,
    deliveryNature: d.deliveryNature,
    provenanceLabel: d.provenanceLabel,
    compositionFamilyId: d.compositionFamilyId,
    primaryDimensions: d.primaryDimensions,
    platformVariants: d.platformVariants,
    headline: d.headline,
    subline: d.subline,
    caption: d.caption,
    platformCaptions: d.platformCaptions,
    hashtags: d.hashtags,
    cta: d.cta,
    smartLinkUrl: d.smartLinkUrl,
    visualPreviewUrl: d.visualPreviewUrl,
    visualPreviewWidth: d.visualPreviewWidth,
    visualPreviewHeight: d.visualPreviewHeight,
    storyboard: d.storyboard,
    carouselSlide: d.carouselSlide,
    videoStatus: d.videoStatus,
    videoHasAudio: d.videoHasAudio,
    videoPreviewUrl: d.videoPreviewUrl,
    exportFormats: d.exportFormats,
    approvalStatus: d.approvalStatus,
    versionNumber: d.versionNumber,
    reviewedAt: d.reviewedAt,
    reviewedByName: d.reviewedByName,
    deliveredAssetId: d.deliveredAssetId,
    deliveredContentItemId: d.deliveredContentItemId,
    artistStatus: d.artistStatus,
    artistNote: d.artistNote,
    artistUpdatedAt: d.artistUpdatedAt,
    unlocked: true,
  };
}

function projectPromoPostForArtist(p: PromoPackPostRecord) {
  return {
    index: p.index,
    id: p.id,
    key: p.key,
    title: p.title,
    creativePurpose: p.creativePurpose,
    compositionFamilyId: p.compositionFamilyId,
    compositionDirection: p.compositionDirection,
    artDirectionNotes: p.artDirectionNotes,
    width: p.width,
    height: p.height,
    aspectRatio: p.aspectRatio,
    visualPreviewUrl: p.visualPreviewUrl,
    visualPreviewSha256: p.visualPreviewSha256,
    visualPreviewSizeBytes: p.visualPreviewSizeBytes,
    usedCoverArt: p.usedCoverArt,
    usedArtistPhoto: p.usedArtistPhoto,
    hasPlaceholders: p.hasPlaceholders,
    missingPlaceholders: p.missingPlaceholders,
    approvalStatus: p.approvalStatus,
    versionNumber: p.versionNumber,
    deliveredAssetId: p.deliveredAssetId,
    updatedAt: p.updatedAt,
  };
}

export function sanitizeCampaignPackageForArtist(
  pkg: ReleaseCampaignPackageRecord | undefined | null
) {
  if (!pkg) return null;

  const isDelivered = pkg.status === "delivered";
  const approvedDeliverables = pkg.deliverables.filter((d) => d.approvalStatus === "approved");
  const unapprovedDeliverables = pkg.deliverables.filter((d) => d.approvalStatus !== "approved");
  const approvedPromoPosts = (pkg.promoPack?.posts || []).filter((p) => p.approvalStatus === "approved");
  const unapprovedPromoPosts = (pkg.promoPack?.posts || []).filter((p) => p.approvalStatus !== "approved");

  const hasPartialUnlock = !isDelivered && (approvedDeliverables.length > 0 || approvedPromoPosts.length > 0);

  const lockedDeliverables = isDelivered
    ? []
    : unapprovedDeliverables.map((d) => ({
        key: d.key,
        title: d.title,
        stage: d.stage,
        stageLabel: d.stageLabel,
        dayOffset: d.dayOffset,
        offsetLabel: d.offsetLabel,
        scheduledDate: d.scheduledDate,
        category: d.category,
        deliverableKind: d.deliverableKind,
        approvalStatus: d.approvalStatus,
        lockReason:
          d.approvalStatus === "adjustment_requested"
            ? "Locked — KeedoHub Studio is refining this item"
            : "Locked — Pending Admin Approval",
      }));

  const baseSummary = {
    id: pkg.id,
    releaseId: pkg.releaseId,
    releaseTitle: pkg.releaseTitle,
    artistName: pkg.artistName,
    releaseDate: pkg.releaseDate,
    templateLibraryVersion: pkg.templateLibraryVersion,
    status: pkg.status,
    delivered: isDelivered,
    campaignSpanDays: pkg.campaignSpanDays,
    earliestScheduledDate: pkg.earliestScheduledDate,
    latestScheduledDate: pkg.latestScheduledDate,
    coverAnchored: pkg.coverAnchored,
    dnaCompletenessScore: pkg.dnaCompletenessScore,
    missingDnaFields: pkg.missingDnaFields,
    honestReadinessNotes: pkg.honestReadinessNotes,
    contextBrief: pkg.contextBrief,
    stageBreakdown: pkg.stageBreakdown,
    unlockedDeliverableCount: isDelivered ? pkg.deliverables.length : approvedDeliverables.length,
    unlockedPromoCount: isDelivered ? (pkg.promoPack?.posts.length || 0) : approvedPromoPosts.length,
    lockedDeliverables,
    lockedPromoCount: isDelivered ? 0 : unapprovedPromoPosts.length,
    qcSummary: {
      totalDeliverables: pkg.deliverables.length,
      approvedCount: pkg.qcSummary.approvedCount,
      pendingApprovalCount: pkg.qcSummary.pendingApprovalCount,
      adjustmentRequestedCount: pkg.qcSummary.adjustmentRequestedCount,
    },
    requestedAt: pkg.requestedAt,
    deliveredAt: pkg.deliveredAt,
    updatedAt: pkg.updatedAt,
  };

  if (!isDelivered && !hasPartialUnlock) {
    // Strictly hide unapproved drafts, internal notes, prompts, and staging previews when 0 items are approved.
    return {
      ...baseSummary,
      deliverables: [],
      promoPack: pkg.promoPack
        ? {
            enabled: true,
            delivered: false,
            libraryVersion: pkg.promoPack.libraryVersion,
            status: pkg.promoPack.status,
            postCount: pkg.promoPack.posts.length,
            posts: [],
          }
        : undefined,
      statusMessage:
        pkg.status === "changes_requested"
          ? "KeedoHub Studio is refining selected items before final founder release approval."
          : pkg.status === "approved_ready_to_deliver"
          ? "Your campaign package is founder-approved and queued for final workspace delivery."
          : "Your 30-day release campaign package is assembled and awaiting Founder Review.",
    };
  }

  const visibleDeliverables = isDelivered ? pkg.deliverables : approvedDeliverables;
  const visiblePromoPosts = isDelivered ? (pkg.promoPack?.posts || []) : approvedPromoPosts;

  return {
    ...baseSummary,
    statusMessage: isDelivered
      ? `All ${pkg.deliverables.length} campaign assets, 10-post 1080×1080 Promo Pack, captions, and schedule posts are delivered and ready to execute.`
      : `${visibleDeliverables.length} of ${pkg.deliverables.length} campaign assets and ${visiblePromoPosts.length} of ${pkg.promoPack?.posts.length || 0} Promo Pack posters are approved and unlocked. Remaining items unlock automatically as admin approves them.`,
    deliverables: visibleDeliverables.map(projectDeliverableForArtist),
    promoPack: pkg.promoPack
      ? {
          enabled: true,
          delivered: isDelivered || visiblePromoPosts.length > 0,
          libraryVersion: pkg.promoPack.libraryVersion,
          status: pkg.promoPack.status,
          contactSheetUrl:
            isDelivered || visiblePromoPosts.length > 0 ? pkg.promoPack.contactSheetUrl : undefined,
          contactSheetSha256:
            isDelivered || visiblePromoPosts.length > 0 ? pkg.promoPack.contactSheetSha256 : undefined,
          contactSheetSizeBytes:
            isDelivered || visiblePromoPosts.length > 0 ? pkg.promoPack.contactSheetSizeBytes : undefined,
          promoDetails: pkg.promoPack.promoDetails,
          missingFields: pkg.promoPack.missingFields,
          honestNotices: pkg.promoPack.honestNotices,
          usedCoverArt: pkg.promoPack.usedCoverArt,
          usedArtistPhoto: pkg.promoPack.usedArtistPhoto,
          qcSummary: pkg.promoPack.qcSummary,
          posts: visiblePromoPosts.map(projectPromoPostForArtist),
          updatedAt: pkg.promoPack.updatedAt,
        }
      : undefined,
  };
}

export function updateArtistDeliverableProgress(params: {
  workspaceId: string;
  releaseId: string;
  deliverableKey: string;
  artistStatus: ArtistCampaignTaskStatus;
  artistNote?: string;
}) {
  const release = db.getReleases(params.workspaceId, { includeArchived: true }).find(
    (r) => r.id === params.releaseId
  );
  if (!release || !release.campaignPackage) {
    const err: any = new Error("Campaign package not found for this release");
    err.statusCode = 404;
    throw err;
  }
  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  const idx = pkg.deliverables.findIndex((d) => d.key === params.deliverableKey);
  if (idx === -1) {
    const err: any = new Error("Campaign deliverable not found");
    err.statusCode = 404;
    throw err;
  }
  const targetRecord = pkg.deliverables[idx];
  if (pkg.status !== "delivered" && targetRecord.approvalStatus !== "approved") {
    const err: any = new Error("Campaign deliverable is awaiting founder approval before execution tracking.");
    err.statusCode = 409;
    throw err;
  }

  const now = new Date().toISOString();
  const target = {
    ...pkg.deliverables[idx],
    artistStatus: params.artistStatus,
    artistNote: params.artistNote !== undefined ? params.artistNote.trim().slice(0, 500) : pkg.deliverables[idx].artistNote,
    artistUpdatedAt: now,
  };
  pkg.deliverables[idx] = target;

  // Sync linked Content Calendar status cleanly
  if (target.deliveredContentItemId) {
    try {
      db.updateContentItem(target.deliveredContentItemId, params.workspaceId, {
        status: params.artistStatus === "posted" ? "published" : "scheduled",
      });
    } catch {
      /* ignore if artist removed calendar entry manually */
    }
  }

  recomputePackageSummary(pkg);
  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);
  return sanitizeCampaignPackageForArtist(pkg);
}

export function buildCampaignDeliverableTextExport(
  deliverable: CampaignDeliverableRecord,
  releaseTitle: string,
  artistName: string
): string {
  const lines = [
    `KEEDOHUB CAMPAIGN DELIVERABLE BRIEF`,
    `====================================`,
    `Release: ${releaseTitle} — ${artistName}`,
    `Deliverable: ${deliverable.title} (${deliverable.offsetLabel} · Scheduled: ${deliverable.scheduledDate}${deliverable.suggestedTimeLocal ? ` ${deliverable.suggestedTimeLocal} ${deliverable.timezone || "UTC"}` : ""})`,
    `Stage: ${deliverable.stageLabel}`,
    `Type: ${deliverable.provenanceLabel}`,
    `Dimensions: ${deliverable.primaryDimensions.label}`,
    ``,
    `READY-TO-POST CAPTION:`,
    deliverable.caption,
    ...(deliverable.platformCaptions
      ? [
          ``,
          `PLATFORM CAPTIONS:`,
          ...Object.entries(deliverable.platformCaptions).map(([plat, text]) => `[${plat.toUpperCase()}] ${text}`),
        ]
      : []),
    ``,
    `HASHTAGS: ${deliverable.hashtags.join(" ")}`,
    `CALL TO ACTION: ${deliverable.cta}`,
    `SMART LINK: ${deliverable.smartLinkUrl}`,
    ``,
    `PLATFORM VARIANTS:`,
    ...deliverable.platformVariants.map(
      (v) => `- ${v.platform} (${v.placement}): ${v.width}x${v.height} (${v.aspectRatio}) — ${v.notes}`
    ),
  ];

  if (deliverable.storyboard) {
    lines.push(
      ``,
      `VIDEO STORYBOARD (${deliverable.storyboard.durationSeconds}s · Hook: ${deliverable.storyboard.hookWindow}):`,
      ...deliverable.storyboard.shots.map(
        (s) => `  [${s.timecode}] Action: ${s.visualAction} | Overlay: "${s.textOverlay}" | Audio: ${s.audioCue}`
      )
    );
  }

  return lines.join("\n");
}

// ============================================================================
// 10-POST PROMO PACK OPERATIONS (UPDATE DETAILS, REVIEW, APPROVE, ZIP EXPORT)
// ============================================================================

export async function updatePromoPackDetails(params: {
  releaseId: string;
  details: PromoPackDetails;
  actor: { id: string; name: string; role: string };
  preserveApprovals?: boolean;
}): Promise<ReleaseCampaignPackageRecord> {
  const release = db.getReleaseByIdGlobal(params.releaseId);
  if (!release || !release.campaignPackage) {
    const err: any = new Error("Campaign package not found for this release");
    err.statusCode = 404;
    throw err;
  }

  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  const artistDNA = db.getArtistDNA(release.workspaceId);
  const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl);
  const verifiedArtistPhotoPath = resolveVerifiedArtistPhotoPath(release.workspaceId, artistDNA, release);
  const dnaReadiness = evaluateDnaReadiness(release, artistDNA, verifiedCoverPath);
  const genre = release.genre || artistDNA?.genre || "Contemporary";

  const existingDetails = pkg.promoPack?.promoDetails || {};
  const nextDetails = extractPromoDetailsFromContext(release.workspaceId, release, artistDNA, {
    ...existingDetails,
    ...(params.details || {}),
  });

  const nextPromoPack = await buildPromoPackForReleaseAsync({
    release,
    artistDNA,
    artistName: pkg.artistName,
    genre,
    verifiedCoverPath,
    verifiedArtistPhotoPath,
    primaryColor: dnaReadiness.primaryColor,
    secondaryColor: dnaReadiness.secondaryColor,
    accentColor: dnaReadiness.accentColor,
    bgHex: dnaReadiness.bgHex,
    styleSignature: dnaReadiness.styleSignature,
    details: nextDetails,
    existingPromoPack: pkg.promoPack,
    actor: params.actor,
  });

  if (params.preserveApprovals && pkg.status === "delivered") {
    nextPromoPack.posts = nextPromoPack.posts.map((p) => ({
      ...p,
      approvalStatus: "approved",
    }));
  }

  pkg.promoPack = nextPromoPack;
  recomputePackageSummary(pkg);
  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);
  return pkg;
}

export async function reviewPromoPackPost(params: {
  releaseId: string;
  postKey: string;
  action: "approve" | "request_adjustment" | "regenerate";
  note?: string;
  directionOverride?: string;
  detailsOverride?: PromoPackDetails;
  actor: { id: string; name: string; role: string };
}): Promise<ReleaseCampaignPackageRecord> {
  const release = db.getReleaseByIdGlobal(params.releaseId);
  if (!release || !release.campaignPackage) {
    const err: any = new Error("Campaign package not found for this release");
    err.statusCode = 404;
    throw err;
  }

  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  if (!pkg.promoPack) {
    const err: any = new Error("10-Post Promo Pack has not been assembled for this release yet");
    err.statusCode = 404;
    throw err;
  }

  const idx = pkg.promoPack.posts.findIndex((p) => p.key === params.postKey || p.id === params.postKey);
  if (idx === -1) {
    const err: any = new Error(`Promo Pack post "${params.postKey}" not found`);
    err.statusCode = 404;
    throw err;
  }

  const target = { ...pkg.promoPack.posts[idx] };
  const now = new Date().toISOString();

  if (params.action === "approve") {
    target.approvalStatus = "approved";
    target.adjustmentReason = undefined;
    target.reviewedAt = now;
    target.reviewedByName = params.actor.name;
    target.founderActorId = params.actor.id;
    if (params.note) target.internalFounderNote = params.note.trim().slice(0, 600);
    pkg.promoPack.posts[idx] = target;
  } else if (params.action === "request_adjustment") {
    const reason = (params.note || params.directionOverride || "").trim();
    if (!reason) {
      const err: any = new Error("Adjustment reason is required when requesting an adjustment");
      err.statusCode = 400;
      throw err;
    }
    target.approvalStatus = "adjustment_requested";
    target.adjustmentReason = reason.slice(0, 600);
    target.reviewedAt = now;
    target.reviewedByName = params.actor.name;
    target.founderActorId = params.actor.id;
    pkg.promoPack.posts[idx] = target;
    if (pkg.status === "delivered") {
      pkg.status = "changes_requested";
    }
  } else if (params.action === "regenerate") {
    const tpl = getPromoPackTemplateByKey(target.key);
    if (!tpl) {
      const err: any = new Error("Promo Pack post template definition missing");
      err.statusCode = 500;
      throw err;
    }
    const artistDNA = db.getArtistDNA(release.workspaceId);
    const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl);
    const verifiedArtistPhotoPath = resolveVerifiedArtistPhotoPath(release.workspaceId, artistDNA, release);
    const dnaReadiness = evaluateDnaReadiness(release, artistDNA, verifiedCoverPath);
    const genre = release.genre || artistDNA?.genre || "Contemporary";

    const mergedDetails = extractPromoDetailsFromContext(release.workspaceId, release, artistDNA, {
      ...pkg.promoPack.promoDetails,
      ...(params.detailsOverride || {}),
    });
    pkg.promoPack.promoDetails = mergedDetails;

    const guidance = (params.directionOverride || params.note || target.adjustmentReason || "").trim();
    const nextVersion = (target.versionNumber || 1) + 1;

    const renderRes = await renderPromoPackPosterPngAsync({
      postTemplate: tpl,
      artistName: pkg.artistName,
      releaseTitle: release.title,
      releaseType: release.releaseType || "Single",
      genre,
      releaseDate: release.releaseDate,
      songStory: guidance ? `${guidance} — ${release.songStory || ""}` : release.songStory,
      lyrics: extractRealLyricExcerpt(release),
      smartLink: resolveSmartLink(release, "release_day"),
      primaryHex: dnaReadiness.accentColor,
      accentHex: dnaReadiness.primaryColor,
      secondaryHex: dnaReadiness.secondaryColor,
      bgHex: dnaReadiness.bgHex,
      styleSignature: dnaReadiness.styleSignature,
      coverPath: verifiedCoverPath,
      artistPhotoPath: verifiedArtistPhotoPath,
      details: mergedDetails,
      seedOffset: nextVersion,
    });

    const stored = storeCoverImageBuffer({
      workspaceId: release.workspaceId,
      releaseId: release.id,
      ext: ".png",
      buffer: renderRes.buffer,
    });

    target.versionNumber = nextVersion;
    target.visualPreviewUrl = stored.publicPath;
    target.visualPreviewSha256 = stored.sha256;
    target.visualPreviewSizeBytes = stored.sizeBytes;
    target.rendererUsed = renderRes.rendererUsed;
    target.usedCoverArt = renderRes.usedCoverArt;
    target.usedArtistPhoto = renderRes.usedArtistPhoto;
    target.hasPlaceholders = renderRes.missingPlaceholders.length > 0;
    target.missingPlaceholders = renderRes.missingPlaceholders;
    target.approvalStatus = "pending_approval";
    target.adjustmentReason = undefined;
    target.reviewedAt = now;
    target.reviewedByName = params.actor.name;
    target.founderActorId = params.actor.id;
    target.internalFounderNote = guidance ? `Regenerated (${guidance})` : "Regenerated cleanly";
    target.internalQcNotes = [
      ...renderRes.rendererNotes,
      `Artist photo used: ${renderRes.usedArtistPhoto ? "yes" : "no"}`,
      `Cover art used: ${renderRes.usedCoverArt ? "yes" : "no"}`,
    ];
    target.updatedAt = now;
    pkg.promoPack.posts[idx] = target;

    // Refresh Contact Sheet PNG cleanly so updated post is immediately visible
    const tileItems = pkg.promoPack.posts.map((p) => ({
      index: p.index,
      key: p.key,
      title: p.title,
      compositionDirection: p.compositionDirection,
      hasPlaceholders: p.hasPlaceholders,
      pngBuffer: readPromoPackPostPngBuffer(release.workspaceId, p) || renderRes.buffer,
    }));
    const sheetBuf = await renderPromoPackContactSheetPngAsync({
      artistName: pkg.artistName,
      releaseTitle: release.title,
      genre,
      themeMode: dnaReadiness.styleSignature.themeMode,
      bgHex: dnaReadiness.bgHex,
      displayFont: dnaReadiness.styleSignature.displayFont,
      monoFont: dnaReadiness.styleSignature.monoFont,
      paletteHexes: [
        dnaReadiness.accentColor,
        dnaReadiness.primaryColor,
        dnaReadiness.secondaryColor,
        dnaReadiness.bgHex,
      ],
      honestNotice: pkg.promoPack.honestNotices[0] || "10-Post 1080x1080 Artist Promo Pack",
      items: tileItems,
    });
    const sheetStored = storeCoverImageBuffer({
      workspaceId: release.workspaceId,
      releaseId: release.id,
      ext: ".png",
      buffer: sheetBuf,
    });
    pkg.promoPack.contactSheetUrl = sheetStored.publicPath;
    pkg.promoPack.contactSheetSha256 = sheetStored.sha256;
    pkg.promoPack.contactSheetSizeBytes = sheetStored.sizeBytes;

    if (pkg.status === "delivered") {
      pkg.status = "pending_founder_review";
    }
  }

  recomputePackageSummary(pkg);
  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);
  return pkg;
}

export function approveAllPromoPackPosts(params: {
  releaseId: string;
  actor: { id: string; name: string; role: string };
  resolveAdjustments?: boolean;
}): {
  campaignPackage: ReleaseCampaignPackageRecord;
  approvedNowCount: number;
  remainingBlockedCount: number;
} {
  const release = db.getReleaseByIdGlobal(params.releaseId);
  if (!release || !release.campaignPackage || !(release.campaignPackage as ReleaseCampaignPackageRecord).promoPack) {
    const err: any = new Error("Promo pack not found for this release");
    err.statusCode = 404;
    throw err;
  }

  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  const now = new Date().toISOString();
  let approvedNowCount = 0;

  pkg.promoPack!.posts = pkg.promoPack!.posts.map((p) => {
    if (p.approvalStatus === "approved") return p;
    if (p.approvalStatus === "adjustment_requested" && !params.resolveAdjustments) {
      return p;
    }
    approvedNowCount += 1;
    return {
      ...p,
      approvalStatus: "approved",
      adjustmentReason: undefined,
      reviewedAt: now,
      reviewedByName: params.actor.name,
      founderActorId: params.actor.id,
    };
  });

  recomputePackageSummary(pkg);
  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);
  const remainingBlockedCount = pkg.promoPack!.posts.filter((p) => p.approvalStatus !== "approved").length;
  return {
    campaignPackage: pkg,
    approvedNowCount,
    remainingBlockedCount,
  };
}

export function readPromoPackPostPngBuffer(
  _workspaceId: string,
  post: PromoPackPostRecord
): Buffer | null {
  const pathOnDisk = resolveVerifiedCoverPath(post.visualPreviewUrl);
  if (pathOnDisk && fs.existsSync(pathOnDisk)) {
    return fs.readFileSync(pathOnDisk);
  }
  return null;
}

export function readPromoPackContactSheetBuffer(pkg: ReleaseCampaignPackageRecord): Buffer | null {
  if (!pkg.promoPack?.contactSheetUrl) return null;
  const pathOnDisk = resolveVerifiedCoverPath(pkg.promoPack.contactSheetUrl);
  if (pathOnDisk && fs.existsSync(pathOnDisk)) {
    return fs.readFileSync(pathOnDisk);
  }
  return null;
}

export function buildPromoPackZipArchive(pkg: ReleaseCampaignPackageRecord): Buffer {
  if (!pkg.promoPack) {
    const err: any = new Error("Promo Pack not assembled");
    err.statusCode = 404;
    throw err;
  }
  const safeBase = `${pkg.artistName}_${pkg.releaseTitle}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "artist_promo_pack";

  const entries: Array<{ name: string; data: Buffer }> = [];

  const sheetBuf = readPromoPackContactSheetBuffer(pkg);
  if (sheetBuf) {
    entries.push({
      name: `${safeBase}_00_contact_sheet.png`,
      data: sheetBuf,
    });
  }

  for (const post of pkg.promoPack.posts) {
    const buf = readPromoPackPostPngBuffer(pkg.workspaceId, post);
    if (buf) {
      const idxStr = String(post.index).padStart(2, "0");
      entries.push({
        name: `${safeBase}_${idxStr}_${post.key}_1080x1080.png`,
        data: buf,
      });
    }
  }

  const readmeLines = [
    `KEEDOHUB — 10-POST ARTIST PROMO PACK (1080x1080)`,
    `================================================`,
    `Artist: ${pkg.artistName}`,
    `Release: ${pkg.releaseTitle} (${pkg.releaseDate})`,
    `Library Version: ${pkg.promoPack.libraryVersion}`,
    ``,
    `INCLUDED DESIGNS:`,
    ...pkg.promoPack.posts.map(
      (p) =>
        `${String(p.index).padStart(2, "0")}. ${p.title} (${p.width}x${p.height}) — ${p.compositionDirection}${
          p.hasPlaceholders ? ` | Placeholders: ${p.missingPlaceholders.join(", ")}` : ""
        }`
    ),
    ``,
    `HONEST READINESS & MISSING PLACEHOLDERS:`,
    ...(pkg.promoPack.honestNotices.length > 0 ? pkg.promoPack.honestNotices : ["All artwork & metadata populated."]),
  ];

  entries.push({
    name: `${safeBase}_README_AND_SPECS.txt`,
    data: Buffer.from(readmeLines.join("\n"), "utf8"),
  });

  return buildStoredZipArchive(entries);
}

