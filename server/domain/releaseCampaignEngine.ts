import crypto from "crypto";
import fs from "fs";
import { execFile, spawnSync } from "child_process";
import { promisify } from "util";
import zlib from "zlib";
import JSZip from "jszip";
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
import { renderVideoDeliverableMp4, renderVideoDeliverableMp4Async, isFfmpegAvailable } from "../audio/videoRenderer.js";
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
  ensureStandardPlatformVariants,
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

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));
  const runners = Array.from({ length: workerCount }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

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

function resolveVerifiedCoverPath(
  coverUrl?: string | null,
  releaseOrWorkspaceId?: ReleaseRecord | string | null
): string | null {
  if (coverUrl && typeof coverUrl === "string") {
    const trimmed = coverUrl.trim();
    if (trimmed.startsWith("/uploads/covers/")) {
      const fileName = trimmed.slice("/uploads/covers/".length);
      const inspected = inspectLocalRasterImage(resolveStoredCoverPath(fileName));
      if (inspected) return inspected;
    } else if (/^[a-zA-Z0-9_\-\.]+\.(png|jpe?g|webp)$/i.test(trimmed)) {
      const inspected = inspectLocalRasterImage(resolveStoredCoverPath(trimmed));
      if (inspected) return inspected;
    }
  }

  if (releaseOrWorkspaceId) {
    const wsId =
      typeof releaseOrWorkspaceId === "string"
        ? releaseOrWorkspaceId
        : releaseOrWorkspaceId.workspaceId;
    const coverAssetId =
      typeof releaseOrWorkspaceId === "object"
        ? releaseOrWorkspaceId?.coverAssetId
        : undefined;
    if (wsId) {
      const assets = db.getAssets(wsId);
      if (coverAssetId) {
        const found = assets.find((a) => a.id === coverAssetId);
        if (found) {
          if (found.storageKey) {
            const inspected = inspectLocalRasterImage(resolveStoredCoverPath(found.storageKey));
            if (inspected) return inspected;
          }
          if (found.url?.startsWith("/uploads/covers/")) {
            const fileName = found.url.slice("/uploads/covers/".length);
            const inspected = inspectLocalRasterImage(resolveStoredCoverPath(fileName));
            if (inspected) return inspected;
          }
        }
      }
      if (coverUrl) {
        const match = assets.find((a) => a.id === coverUrl || a.url === coverUrl);
        if (match) {
          if (match.storageKey) {
            const inspected = inspectLocalRasterImage(resolveStoredCoverPath(match.storageKey));
            if (inspected) return inspected;
          }
          if (match.url?.startsWith("/uploads/covers/")) {
            const fileName = match.url.slice("/uploads/covers/".length);
            const inspected = inspectLocalRasterImage(resolveStoredCoverPath(fileName));
            if (inspected) return inspected;
          }
        }
      }
    }
  }
  return null;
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

type CampaignThemeMode = "dna" | "obsidian" | "ivory";

export interface CampaignVariantRenderOverrides {
  themeMode?: CampaignThemeMode;
  accentColor?: string;
  primaryColor?: string;
  headline?: string;
  releaseDate?: string;
  cta?: string;
}

function parseRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex, "#080808").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function isHexLightColor(hex: string): boolean {
  const [r, g, b] = parseRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58;
}

function shiftHexColor(hex: string, delta: number): string {
  const [r, g, b] = parseRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = clamp(r + delta).toString(16).padStart(2, "0");
  const ng = clamp(g + delta).toString(16).padStart(2, "0");
  const nb = clamp(b + delta).toString(16).padStart(2, "0");
  return `#${nr}${ng}${nb}`.toUpperCase();
}

function contrastTextOnHex(hex: string): string {
  return isHexLightColor(hex) ? "#0B0B0D" : "#FFFFFF";
}

function safeOptionalHex(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : undefined;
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
  themeMode?: CampaignThemeMode;
  ctaText?: string;
};

function resolveVectorPalette(input: ArtboardRenderInput) {
  const mode: CampaignThemeMode = input.themeMode || "dna";
  const accent = safeOptionalHex(input.accentColor) || "#FF1E1E";
  const accentInk = contrastTextOnHex(accent);

  if (mode === "obsidian") {
    return {
      isLight: false,
      canvas: "#080808",
      frame: "#0B0B0B",
      card: "#111115",
      cardAlt: "#0D0D11",
      border: "#252525",
      borderSubtle: "#1D1D24",
      grid: "#151519",
      tick: "#3A3A3A",
      ink: "#F1EEE7",
      muted: "#A1A1AA",
      dim: "#71717A",
      accent,
      accentInk,
      vinylBg: "#141417",
      vinylRing: "#2A2A32",
      bar1: "#252525",
      bar2: "#383840",
      bar3: "#5A5A64",
      coverBorder: "#F1EEE7",
      nodeIdle: "#171717",
    };
  }

  if (mode === "ivory") {
    return {
      isLight: true,
      canvas: "#F5F0E6",
      frame: "#FAF7F1",
      card: "#FFFFFF",
      cardAlt: "#F1ECE2",
      border: "#D4CCC0",
      borderSubtle: "#E4DDD2",
      grid: "#EAE4D9",
      tick: "#8C857A",
      ink: "#121216",
      muted: "#57534E",
      dim: "#78716C",
      accent,
      accentInk,
      vinylBg: "#18181B",
      vinylRing: "#3F3F46",
      bar1: "#D6CFC3",
      bar2: "#B3ABA0",
      bar3: "#7A736A",
      coverBorder: "#18181B",
      nodeIdle: "#FAF7F1",
    };
  }

  // "dna" — Honor artist's approved Visual Identity / DNA primary + secondary + accent palette
  const rawPrimary = safeOptionalHex(input.primaryColor) || safeOptionalHex(input.styleSignature?.primaryHex) || "#0E0E14";
  const isLight = isHexLightColor(rawPrimary);
  if (isLight) {
    return {
      isLight: true,
      canvas: rawPrimary,
      frame: shiftHexColor(rawPrimary, 6),
      card: shiftHexColor(rawPrimary, 14),
      cardAlt: shiftHexColor(rawPrimary, -8),
      border: shiftHexColor(rawPrimary, -34),
      borderSubtle: shiftHexColor(rawPrimary, -20),
      grid: shiftHexColor(rawPrimary, -14),
      tick: shiftHexColor(rawPrimary, -80),
      ink: "#111216",
      muted: "#4B505A",
      dim: "#6B7280",
      accent,
      accentInk,
      vinylBg: "#18181B",
      vinylRing: "#3F3F46",
      bar1: shiftHexColor(rawPrimary, -26),
      bar2: shiftHexColor(rawPrimary, -52),
      bar3: shiftHexColor(rawPrimary, -86),
      coverBorder: "#141418",
      nodeIdle: shiftHexColor(rawPrimary, 8),
    };
  }

  // Dark DNA palette (tinted to the artist's actual primary brand hue!)
  const darkBase = rawPrimary;
  return {
    isLight: false,
    canvas: darkBase,
    frame: shiftHexColor(darkBase, 5),
    card: shiftHexColor(darkBase, 14),
    cardAlt: shiftHexColor(darkBase, 9),
    border: shiftHexColor(darkBase, 34),
    borderSubtle: shiftHexColor(darkBase, 24),
    grid: shiftHexColor(darkBase, 18),
    tick: shiftHexColor(darkBase, 68),
    ink: "#F1EEE7",
    muted: "#B4B4BE",
    dim: "#82828E",
    accent,
    accentInk,
    vinylBg: shiftHexColor(darkBase, 10),
    vinylRing: shiftHexColor(darkBase, 42),
    bar1: shiftHexColor(darkBase, 28),
    bar2: shiftHexColor(darkBase, 48),
    bar3: shiftHexColor(darkBase, 76),
    coverBorder: "#F1EEE7",
    nodeIdle: shiftHexColor(darkBase, 14),
  };
}

function buildPreReleaseMusicVectorArgs(
  input: ArtboardRenderInput,
  w: number,
  h: number,
  displayFont: string,
  monoFont: string,
  bodyFont: string
): { args: string[]; w: number; h: number; primary: string; accent: string } {
  const isTall = h >= w * 1.4; // 1080x1920 (9:16)
  const isSquare = Math.abs(w - h) < 50; // 1080x1080 (1:1)
  const aspectLabel = isTall ? "9:16 TIKTOK / REEL" : isSquare ? "1:1 X / SQUARE" : "4:5 IG / FEED";

  const pal = resolveVectorPalette(input);
  const pad = Math.round(w * 0.036); // ~39px on 1080
  const innerX = pad + 40;
  const innerR = w - pad - 40;
  const innerW = innerR - innerX;
  const headerBottom = isTall ? 116 : 96;
  const footerTop = h - (isTall ? 112 : 92);

  const cleanTitle = cleanGraphicText(input.releaseTitle, 38).toUpperCase();
  const cleanArtist = cleanGraphicText(input.artistName, 36);
  const cleanDate = cleanGraphicText(input.releaseDate, 20) || "COMING SOON";
  const cleanGenre = cleanGraphicText(input.genre, 26) || "Independent";
  const cleanHeadline = cleanGraphicText(input.headline, 84);
  const cleanCta = cleanGraphicText(input.ctaText || "", 26).toUpperCase();
  const cleanOffset = cleanGraphicText(input.offsetLabel, 14).toUpperCase() || "PRE-RELEASE";
  const hasCover = Boolean(input.coverPath && fs.existsSync(input.coverPath));

  const primary = pal.canvas;
  const accent = pal.accent;

  const args: string[] = [
    "-size",
    `${w}x${h}`,
    `xc:${pal.canvas}`,
  ];

  // Clean state-resetting draw helpers (prevents stroke/gravity leakage across ImageMagick ops)
  const pushRect = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    fill: string,
    stroke = "none",
    strokeW = 0,
    radius = 0
  ) => {
    args.push("-fill", fill, "-stroke", stroke, "-strokewidth", String(strokeW));
    const coords = `${Math.round(x1)},${Math.round(y1)} ${Math.round(x2)},${Math.round(y2)}`;
    args.push("-draw", radius > 0 ? `roundrectangle ${coords} ${radius},${radius}` : `rectangle ${coords}`);
  };

  const pushLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: string,
    strokeW = 1,
    dash?: string
  ) => {
    args.push("-fill", "none", "-stroke", stroke, "-strokewidth", String(strokeW));
    if (dash) {
      args.push("-draw", `stroke-dasharray ${dash} line ${Math.round(x1)},${Math.round(y1)} ${Math.round(x2)},${Math.round(y2)}`);
    } else {
      args.push("-draw", `line ${Math.round(x1)},${Math.round(y1)} ${Math.round(x2)},${Math.round(y2)}`);
    }
  };

  const pushCircle = (
    cx: number,
    cy: number,
    r: number,
    fill: string,
    stroke = "none",
    strokeW = 0,
    dash?: string
  ) => {
    args.push("-fill", fill, "-stroke", stroke, "-strokewidth", String(strokeW));
    const rx = Math.round(cx);
    const ry = Math.round(cy);
    const rr = Math.round(r);
    args.push(
      "-draw",
      dash
        ? `stroke-dasharray ${dash} circle ${rx},${ry} ${rx},${ry - rr}`
        : `circle ${rx},${ry} ${rx},${ry - rr}`
    );
  };

  const pushPoly = (pts: Array<[number, number]>, fill: string, stroke = "none", strokeW = 0) => {
    args.push("-fill", fill, "-stroke", stroke, "-strokewidth", String(strokeW));
    args.push(
      "-draw",
      `polygon ${pts.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(" ")}`
    );
  };

  // NOTE: In ImageMagick `-gravity NorthWest`, `-annotate +x+y` aligns the TOP-LEFT of text to (x, y).
  const pushText = (
    x: number,
    y: number,
    text: string,
    font: string,
    size: number,
    fill: string
  ) => {
    if (!text) return;
    args.push(
      "-gravity",
      "NorthWest",
      "-stroke",
      "none",
      "-strokewidth",
      "0",
      "-font",
      font,
      "-pointsize",
      String(size),
      "-fill",
      fill,
      "-annotate",
      `+${Math.round(x)}+${Math.round(y)}`,
      escapeMagickText(text)
    );
  };

  const pushRightText = (
    rightMargin: number,
    y: number,
    text: string,
    font: string,
    size: number,
    fill: string
  ) => {
    if (!text) return;
    args.push(
      "-gravity",
      "NorthEast",
      "-stroke",
      "none",
      "-strokewidth",
      "0",
      "-font",
      font,
      "-pointsize",
      String(size),
      "-fill",
      fill,
      "-annotate",
      `+${Math.round(rightMargin)}+${Math.round(y)}`,
      escapeMagickText(text)
    );
    args.push("-gravity", "NorthWest");
  };

  const wrapLines = (text: string, maxChars: number, maxLines: number): string[] => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (lines.length >= maxLines) {
          current = "";
          break;
        }
        current = word.length > maxChars ? word.slice(0, maxChars - 1) + "…" : word;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  };

  const pushCoverArt = (x: number, y: number, wBox: number, hBox: number, borderColor = "#F1EEE7", borderW = 2.5) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(wBox);
    const rh = Math.round(hBox);
    if (hasCover && input.coverPath) {
      args.push(
        "(",
        input.coverPath,
        "-resize",
        `${rw}x${rh}^`,
        "-gravity",
        "center",
        "-extent",
        `${rw}x${rh}`,
        ")",
        "-gravity",
        "NorthWest",
        "-geometry",
        `+${rx}+${ry}`,
        "-composite",
        // Reset geometry so subsequent annotations never inherit offset
        "-geometry",
        "+0+0"
      );
      if (borderW > 0) {
        pushRect(rx, ry, rx + rw, ry + rh, "none", borderColor, borderW);
      }
    } else {
      pushRect(rx, ry, rx + rw, ry + rh, pal.card, borderColor, borderW || 2);
      pushCircle(rx + rw / 2, ry + rh / 2, Math.min(rw, rh) * 0.24, "none", pal.accent, 2);
      pushText(rx + 28, ry + rh / 2 - 18, cleanTitle.slice(0, 18), displayFont, 26, pal.ink);
    }
  };

  const pushVinylDisc = (cx: number, cy: number, r: number) => {
    pushCircle(cx, cy, r, pal.vinylBg, pal.vinylRing, 2);
    pushCircle(cx, cy, r * 0.88, "none", shiftHexColor(pal.vinylBg, 14), 1.2);
    pushCircle(cx, cy, r * 0.74, "none", shiftHexColor(pal.vinylBg, 10), 1.2);
    pushCircle(cx, cy, r * 0.60, "none", shiftHexColor(pal.vinylBg, 14), 1.2);
    pushCircle(cx, cy, r * 0.46, "none", shiftHexColor(pal.vinylBg, 10), 1.2);
    pushLine(cx + r * 0.22, cy - r * 0.72, cx + r * 0.56, cy - r * 0.28, shiftHexColor(pal.vinylBg, 26), 2);
    pushLine(cx + r * 0.30, cy + r * 0.68, cx + r * 0.62, cy + r * 0.24, shiftHexColor(pal.vinylBg, 20), 1.5);
    pushCircle(cx, cy, r * 0.30, pal.accent, pal.ink, 1.5);
    pushCircle(cx, cy, r * 0.16, "none", shiftHexColor(pal.accent, -30), 1);
    pushCircle(cx, cy, r * 0.08, pal.vinylBg, "none", 0);
  };

  const pushWaveform = (
    x: number,
    centerY: number,
    count: number,
    barW: number,
    gap: number,
    maxHalfH: number,
    hotStart: number,
    hotEnd: number
  ) => {
    const heights = [0.35, 0.58, 0.42, 0.85, 0.64, 0.96, 0.55, 0.78, 1.0, 0.72, 0.88, 0.48, 0.66, 0.38, 0.74, 0.52, 0.90, 0.60, 0.44, 0.80, 0.50, 0.70, 0.40, 0.62];
    for (let i = 0; i < count; i++) {
      const hFrac = heights[i % heights.length];
      const bh = Math.max(6, Math.round(maxHalfH * hFrac));
      const bx = x + i * (barW + gap);
      const isHot = i >= hotStart && i <= hotEnd;
      pushRect(bx, centerY - bh, bx + barW, centerY + bh, isHot ? pal.accent : pal.ink);
    }
  };

  const pushFiveStageAxis = (axisY: number, activeStages: string[]) => {
    const stages = ["RELEASE", "CREATE", "PROMOTE", "DISCOVER", "GROW"];
    const startX = innerX + 26;
    const endX = innerR - 26;
    const step = (endX - startX) / (stages.length - 1);
    pushLine(startX, axisY, endX, axisY, pal.border, 2);
    pushLine(startX, axisY, startX + step * 1.4, axisY, pal.ink, 1.5);
    stages.forEach((label, idx) => {
      const nx = startX + idx * step;
      const active = activeStages.includes(label);
      pushCircle(nx, axisY, active ? 8 : 6, active ? pal.accent : pal.nodeIdle, active ? pal.accent : pal.ink, 2);
      args.push(
        "-gravity",
        "North",
        "-stroke",
        "none",
        "-strokewidth",
        "0",
        "-font",
        monoFont,
        "-pointsize",
        "12",
        "-fill",
        active ? pal.ink : pal.muted,
        "-annotate",
        `+${Math.round(nx - w / 2)}+${Math.round(axisY + 20)}`,
        label
      );
    });
    args.push("-gravity", "NorthWest");
  };

  const pushCornerBrackets = (x: number, y: number, wBox: number, hBox: number, len = 42, thick = 4) => {
    const x2 = x + wBox;
    const y2 = y + hBox;
    pushRect(x - 1, y - 1, x + len, y + thick - 1, pal.accent);
    pushRect(x - 1, y - 1, x + thick - 1, y + len, pal.accent);
    pushRect(x2 - len, y - 1, x2 + 1, y + thick - 1, pal.ink);
    pushRect(x2 - thick + 1, y - 1, x2 + 1, y + len, pal.ink);
    pushRect(x - 1, y2 - thick + 1, x + len, y2 + 1, pal.ink);
    pushRect(x - 1, y2 - len, x + thick - 1, y2 + 1, pal.ink);
    pushRect(x2 - len, y2 - thick + 1, x2 + 1, y2 + 1, pal.accent);
    pushRect(x2 - thick + 1, y2 - len, x2 + 1, y2 + 1, pal.accent);
  };

  // --- Shared Architectural Frame (matches HeroCareerSystemVector.tsx) ---
  pushRect(pad, pad, w - pad, h - pad, pal.frame, pal.border, 2, 10);
  pushLine(pad, headerBottom, w - pad, headerBottom, pal.borderSubtle, 1);
  pushLine(pad, footerTop, w - pad, footerTop, pal.borderSubtle, 1);
  pushLine(Math.round(w * 0.34), headerBottom, Math.round(w * 0.34), footerTop, pal.grid, 1);
  pushLine(Math.round(w * 0.66), headerBottom, Math.round(w * 0.66), footerTop, pal.grid, 1);

  // Corner registration ticks on outer frame
  const tk = 12;
  pushRect(pad + 8, pad + 8, pad + 8 + tk, pad + 10, pal.tick);
  pushRect(pad + 8, pad + 8, pad + 10, pad + 8 + tk, pal.tick);
  pushRect(w - pad - 8 - tk, pad + 8, w - pad - 8, pad + 10, pal.tick);
  pushRect(w - pad - 10, pad + 8, w - pad - 8, pad + 8 + tk, pal.tick);
  pushRect(pad + 8, h - pad - 10, pad + 8 + tk, h - pad - 8, pal.tick);
  pushRect(pad + 8, h - pad - 8 - tk, pad + 10, h - pad - 8, pal.tick);
  pushRect(w - pad - 8 - tk, h - pad - 10, w - pad - 8, h - pad - 8, pal.tick);
  pushRect(w - pad - 10, h - pad - 8 - tk, w - pad - 8, h - pad - 8, pal.tick);

  // Top Registration Masthead
  const mastY = Math.round((pad + headerBottom) / 2);
  pushRect(innerX, mastY - 7, innerX + 14, mastY + 7, pal.accent);
  pushText(innerX + 24, mastY - 9, "KEEDOHUB // ARTIST CAREER OS", monoFont, 15, pal.ink);
  pushRightText(pad + 40, mastY - 9, `${cleanOffset}  ·  ${aspectLabel}`, monoFont, 14, pal.muted);

  const drawFooter = (leftText: string, rightText: string) => {
    const fy = Math.round((footerTop + (h - pad)) / 2) - 7;
    pushText(innerX, fy, leftText, monoFont, 12, pal.dim);
    pushRightText(pad + 40, fy, rightText, monoFont, 12, pal.accent);
  };

  const key = input.deliverableKey;

  if (key === "release_date_announcement") {
    const topY = headerBottom + (isTall ? 46 : isSquare ? 28 : 38);
    pushText(innerX, topY, "01 // OFFICIAL RELEASE DATE ANNOUNCEMENT", monoFont, 14, pal.accent);
    pushText(innerX, topY + 26, cleanTitle, displayFont, isTall ? 56 : isSquare ? 42 : 48, pal.ink);
    pushText(
      innerX,
      topY + (isTall ? 92 : isSquare ? 74 : 84),
      `${cleanArtist}  ·  ${cleanGenre.toUpperCase()}`,
      bodyFont,
      isSquare ? 18 : 21,
      pal.muted
    );

    const artSize = isTall ? 560 : isSquare ? 400 : 470;
    const artX = innerX + (isTall ? 20 : 10);
    const artY = topY + (isTall ? 156 : isSquare ? 114 : 136);
    const discR = Math.round(artSize * 0.45);
    const discCx = artX + artSize + Math.round(artSize * 0.14);
    const discCy = artY + Math.round(artSize / 2);

    pushCircle(discCx, discCy, discR + 22, "none", pal.borderSubtle, 1, "6 8");
    pushVinylDisc(discCx, discCy, discR);
    pushCoverArt(artX, artY, artSize, artSize, pal.coverBorder, 2.5);

    const bannerY = artY + artSize + (isTall ? 54 : isSquare ? 28 : 38);
    const bannerH = isTall ? 78 : isSquare ? 60 : 68;
    pushRect(innerX, bannerY, innerR, bannerY + bannerH, pal.accent, "none", 0, 6);
    pushText(
      innerX + 26,
      bannerY + Math.round((bannerH - (isSquare ? 22 : 26)) / 2),
      `OUT GLOBALLY  //  ${cleanDate}`,
      displayFont,
      isSquare ? 22 : 26,
      pal.accentInk
    );
    pushRightText(
      pad + 64,
      bannerY + Math.round((bannerH - 14) / 2),
      cleanCta || "PRE-SAVE ACTIVE",
      monoFont,
      14,
      pal.accentInk
    );

    const waveCardY = bannerY + bannerH + (isTall ? 38 : isSquare ? 20 : 28);
    const waveCardH = isTall ? 148 : isSquare ? 112 : 128;
    pushRect(innerX, waveCardY, innerR, waveCardY + waveCardH, pal.card, pal.border, 1.5, 6);
    pushText(innerX + 24, waveCardY + 18, "MASTER AUDIO STEM", monoFont, 12, pal.accent);
    pushRightText(pad + 64, waveCardY + 18, "WAV  ·  24-BIT / 48KHZ STEREO", monoFont, 12, pal.muted);
    pushWaveform(
      innerX + 24,
      waveCardY + Math.round(waveCardH * 0.64),
      22,
      12,
      Math.round((innerW - 48 - 22 * 12) / 21),
      isSquare ? 24 : 32,
      7,
      11
    );

    if (!isSquare) {
      const specY = waveCardY + waveCardH + (isTall ? 38 : 26);
      const specH = isTall ? 168 : 114;
      pushRect(innerX, specY, innerR, specY + specH, pal.cardAlt, pal.borderSubtle, 1.5, 6);
      const colW = Math.floor(innerW / 3);
      pushLine(innerX + colW, specY + 18, innerX + colW, specY + specH - 18, pal.borderSubtle, 1);
      pushLine(innerX + colW * 2, specY + 18, innerX + colW * 2, specY + specH - 18, pal.borderSubtle, 1);
      const lblY = specY + (isTall ? 44 : 26);
      const valY = specY + (isTall ? 78 : 54);
      pushText(innerX + 24, lblY, "RELEASE TYPE", monoFont, 12, pal.dim);
      pushText(innerX + 24, valY, "SINGLE MASTER", displayFont, 20, pal.ink);
      pushText(innerX + colW + 24, lblY, "GLOBAL DROP", monoFont, 12, pal.dim);
      pushText(innerX + colW + 24, valY, cleanDate, displayFont, 20, pal.ink);
      pushText(innerX + colW * 2 + 24, lblY, "GENRE LANE", monoFont, 12, pal.dim);
      pushText(innerX + colW * 2 + 24, valY, cleanGenre.toUpperCase().slice(0, 14), displayFont, 20, pal.accent);
      if (isTall) {
        pushText(innerX + 24, specY + 124, "SPOTIFY  ·  APPLE MUSIC  ·  BOOMPLAY  ·  AUDIOMACK  ·  TIDAL", monoFont, 13, pal.muted);
      }
    }

    if (isTall) {
      pushFiveStageAxis(footerTop - 78, ["RELEASE"]);
    }

    drawFooter("SPOTIFY · APPLE MUSIC · BOOMPLAY · AUDIOMACK · TIDAL", "01 / 05");
  } else if (key === "dsp_curator_pitch_pack") {
    const topY = headerBottom + (isTall ? 46 : isSquare ? 28 : 38);
    pushText(innerX, topY, "02 // DSP & PLAYLIST CURATOR DOSSIER", monoFont, 14, pal.accent);
    pushText(
      innerX,
      topY + 26,
      `CURATOR BRIEF // ${cleanTitle}`,
      displayFont,
      isTall ? 46 : isSquare ? 36 : 42,
      pal.ink
    );
    pushText(innerX, topY + (isTall ? 84 : 74), `${cleanArtist}  ·  Editorial Pitch Package`, bodyFont, 19, pal.muted);

    const rowY = topY + (isTall ? 138 : isSquare ? 112 : 122);
    const artSize = isTall ? 440 : isSquare ? 330 : 390;
    pushCoverArt(innerX, rowY, artSize, artSize, pal.coverBorder, 2.5);

    const specX = innerX + artSize + 28;
    pushRect(specX, rowY, innerR, rowY + artSize, pal.card, pal.border, 1.5, 6);
    pushRect(specX + 24, rowY + 26, specX + 54, rowY + 32, pal.accent);
    pushText(specX + 24, rowY + 46, "CURATOR INDEX DATA", monoFont, 13, pal.accent);

    const fields: Array<[string, string]> = [
      ["ARTIST", cleanArtist.slice(0, 24)],
      ["GENRE FOCUS", cleanGenre.slice(0, 24)],
      ["RELEASE DATE", cleanDate],
      ["SUBMISSION", cleanCta || "7+ DAYS PRE-RELEASE"],
    ];
    let curY = rowY + 84;
    const rowStep = isSquare ? 56 : isTall ? 80 : 68;
    for (const [label, val] of fields) {
      pushLine(specX + 24, curY - 10, innerR - 24, curY - 10, pal.borderSubtle, 1);
      pushText(specX + 24, curY, label, monoFont, 11, pal.dim);
      pushText(specX + 24, curY + 18, val, bodyFont, isSquare ? 16 : 18, pal.ink);
      curY += rowStep;
    }

    const lowerY = rowY + artSize + (isTall ? 48 : isSquare ? 26 : 36);
    const lowerH = footerTop - lowerY - (isTall ? 150 : 28);
    pushRect(innerX, lowerY, innerR, lowerY + lowerH, pal.cardAlt, pal.borderSubtle, 1.5, 6);

    const radarR = isSquare ? 96 : isTall ? 160 : 138;
    const radarCx = innerX + Math.round(innerW * (isTall ? 0.5 : 0.25));
    const radarCy = lowerY + Math.round(lowerH * (isTall ? 0.42 : 0.52));
    pushCircle(radarCx, radarCy, radarR, "none", pal.border, 1.5);
    pushCircle(radarCx, radarCy, radarR * 0.68, "none", pal.tick, 1.5, "5 7");
    pushCircle(radarCx, radarCy, radarR * 0.36, pal.nodeIdle, pal.accent, 2);
    const nodes: Array<[number, number, string, boolean]> = [
      [-0.72, -0.62, "FRESH FINDS", false],
      [0.74, -0.58, "EDITORIAL", false],
      [0.70, 0.64, "NEW MUSIC", true],
      [-0.68, 0.58, "DISCOVERY", false],
    ];
    for (const [dx, dy, , isRed] of nodes) {
      const nx = radarCx + dx * radarR;
      const ny = radarCy + dy * radarR;
      pushLine(radarCx, radarCy, nx, ny, pal.ink, 1);
      pushCircle(nx, ny, isRed ? 6 : 5, isRed ? pal.accent : pal.ink);
    }
    pushCircle(radarCx, radarCy, 8, pal.accent);

    const pitchX = isTall ? innerX + 36 : radarCx + radarR + 48;
    const pitchY = isTall ? radarCy + radarR + 44 : lowerY + Math.round(lowerH * 0.2);
    const pitchMaxChars = isTall ? 52 : isSquare ? 34 : 38;
    pushText(pitchX, pitchY, "EDITORIAL PITCH ANGLE", monoFont, 12, pal.accent);
    const sonicLines = wrapLines(cleanHeadline, pitchMaxChars, 3);
    sonicLines.forEach((line, idx) => {
      pushText(pitchX, pitchY + 26 + idx * 28, line, displayFont, isSquare ? 20 : 22, pal.ink);
    });
    const noteY = pitchY + 26 + sonicLines.length * 28 + 14;
    const quoteLines = wrapLines(
      `"Lead track prepared for editorial curation — submit through Spotify for Artists at least 7 days before ${cleanDate}."`,
      isTall ? 60 : 44,
      4
    );
    quoteLines.forEach((line, idx) => {
      pushText(pitchX, noteY + idx * 22, line, bodyFont, 15, pal.muted);
    });

    if (isTall) {
      pushFiveStageAxis(footerTop - 78, ["RELEASE", "DISCOVER"]);
    }

    drawFooter("SPOTIFY FOR ARTISTS // VERIFIED CURATION DOSSIER", "02 / 05");
  } else if (key === "teaser_reel_storyboard_1") {
    const topY = headerBottom + (isTall ? 46 : isSquare ? 28 : 38);
    pushText(innerX, topY, "03 // 15-SECOND SOUND HOOK STORYBOARD", monoFont, 14, pal.accent);
    pushText(
      innerX,
      topY + 26,
      `HOOK BLUEPRINT // ${cleanTitle}`,
      displayFont,
      isTall ? 44 : isSquare ? 35 : 40,
      pal.ink
    );
    pushText(innerX, topY + (isTall ? 84 : 74), `${cleanArtist}  ·  Short-Form Vertical Teaser Cut`, bodyFont, 19, pal.muted);

    const rowY = topY + (isTall ? 136 : isSquare ? 112 : 122);
    const vpW = isTall ? 420 : isSquare ? 280 : 350;
    const vpH = isTall ? 720 : isSquare ? 468 : 590;
    pushCoverArt(innerX, rowY, vpW, vpH, pal.coverBorder, 2.5);
    pushRect(innerX + 2, rowY + 2, innerX + vpW - 2, rowY + 52, "rgba(8,8,8,0.68)");
    pushRect(innerX + 2, rowY + vpH - 58, innerX + vpW - 2, rowY + vpH - 2, "rgba(8,8,8,0.72)");
    pushRect(innerX + 20, rowY + 20, innerX + vpW - 20, rowY + vpH - 20, "none", "rgba(241,238,231,0.32)", 1, 8);
    pushCircle(innerX + 36, rowY + 30, 5, pal.accent);
    pushText(innerX + 48, rowY + 22, "REC 00:15", monoFont, 12, "#F1EEE7");
    pushText(innerX + 34, rowY + vpH - 38, cleanCta || "9:16 REEL HOOK", monoFont, 12, "#F1EEE7");
    const pcx = innerX + Math.round(vpW / 2);
    const pcy = rowY + Math.round(vpH / 2);
    pushCircle(pcx, pcy, isSquare ? 34 : 42, pal.accent, "#F1EEE7", 2.5);
    const tri = isSquare ? 12 : 15;
    pushPoly(
      [
        [pcx - Math.round(tri * 0.55), pcy - tri],
        [pcx - Math.round(tri * 0.55), pcy + tri],
        [pcx + tri, pcy],
      ],
      pal.accentInk
    );

    const cueX = innerX + vpW + 26;
    pushRect(cueX, rowY, innerR, rowY + vpH, pal.card, pal.border, 1.5, 6);
    pushRect(cueX + 24, rowY + 24, cueX + 54, rowY + 30, pal.accent);
    pushText(cueX + 24, rowY + 44, "15-SECOND SHOT BREAKDOWN", monoFont, 13, pal.accent);

    const shots = [
      {
        tc: "00:00 – 00:03",
        tag: "INTRO BUILD",
        desc: "Atmospheric dusk mood tease with slow push-in motion.",
      },
      {
        tc: "00:03 – 00:10",
        tag: "CHORUS DROP",
        desc: "Vocal hook lip-sync synced precisely to the snare drop.",
      },
      {
        tc: "00:10 – 00:15",
        tag: cleanCta || "PRE-SAVE CTA",
        desc: `Official artwork lockup + link in bio for ${cleanDate}.`,
      },
    ];
    let sy = rowY + (isSquare ? 82 : 96);
    const stepH = Math.floor((vpH - (isSquare ? 140 : 170)) / 3);
    const maxDescChars = isTall ? 32 : isSquare ? 34 : 33;
    shots.forEach((s, idx) => {
      pushLine(cueX + 24, sy - 10, innerR - 24, sy - 10, pal.borderSubtle, 1);
      pushRect(cueX + 24, sy + 2, cueX + 30, sy + 18, idx === 1 ? pal.accent : pal.ink);
      pushText(cueX + 40, sy + 2, `${s.tc}  ·  ${s.tag}`, monoFont, 12, idx === 1 ? pal.accent : pal.ink);
      const lines = wrapLines(s.desc, maxDescChars, 3);
      lines.forEach((ln, lIdx) => {
        pushText(cueX + 24, sy + 30 + lIdx * 23, ln, bodyFont, isSquare ? 15 : 16, pal.muted);
      });
      sy += stepH;
    });

    pushText(cueX + 24, rowY + vpH - 44, "AUDIO: 15S CHORUS SYNC · 44.1KHZ LOSSLESS", monoFont, 11, pal.dim);

    const waveY = rowY + vpH + (isTall ? 44 : isSquare ? 22 : 30);
    const waveH = isTall ? 220 : isSquare ? 116 : 156;
    pushRect(innerX, waveY, innerR, waveY + waveH, pal.cardAlt, pal.borderSubtle, 1.5, 6);
    pushText(innerX + 24, waveY + 18, "CHORUS DROP WINDOW [00:03 – 00:10]", monoFont, 12, pal.accent);
    pushRightText(pad + 64, waveY + 18, "PEAK RETENTION ZONE", monoFont, 12, pal.muted);
    pushWaveform(
      innerX + 24,
      waveY + Math.round(waveH * 0.60),
      24,
      12,
      Math.round((innerW - 48 - 24 * 12) / 23),
      isSquare ? 24 : isTall ? 52 : 36,
      5,
      15
    );
    if (isTall) {
      pushText(innerX + 24, waveY + waveH - 36, "00:00", monoFont, 12, pal.dim);
      pushRightText(pad + 64, waveY + waveH - 36, "00:15", monoFont, 12, pal.dim);
      pushFiveStageAxis(footerTop - 78, ["CREATE", "PROMOTE"]);
    }

    drawFooter("TIKTOK · INSTAGRAM REELS · YOUTUBE SHORTS // VERTICAL CUT", "03 / 05");
  } else if (key === "countdown_7day_story") {
    const topY = headerBottom + (isTall ? 56 : isSquare ? 30 : 42);
    pushText(innerX, topY, "04 // LAUNCH COUNTDOWN  ·  48-HOUR ALERT", monoFont, 14, pal.accent);
    pushText(innerX, topY + 26, "T - 2 DAYS", displayFont, isTall ? 132 : isSquare ? 88 : 110, pal.ink);
    pushRect(innerX, topY + (isTall ? 172 : isSquare ? 124 : 148), innerX + 220, topY + (isTall ? 184 : isSquare ? 134 : 159), pal.accent);
    pushText(
      innerX,
      topY + (isTall ? 204 : isSquare ? 148 : 176),
      `"${cleanTitle}" arrives ${cleanDate}  ·  ${cleanArtist}`,
      bodyFont,
      isSquare ? 19 : 22,
      pal.muted
    );

    const artSize = isTall ? 580 : isSquare ? 400 : 490;
    const artX = Math.round((w - artSize) / 2);
    const artY = topY + (isTall ? 290 : isSquare ? 204 : 244);
    pushCircle(artX + artSize / 2, artY + artSize / 2, Math.round(artSize * 0.62), "none", pal.borderSubtle, 1, "6 8");
    pushCoverArt(artX, artY, artSize, artSize, pal.border, 1.5);
    pushCornerBrackets(artX - 10, artY - 10, artSize + 20, artSize + 20, 44, 5);

    const barY = artY + artSize + (isTall ? 78 : isSquare ? 36 : 52);
    const barColors = [pal.bar1, pal.bar2, pal.bar3, pal.ink, pal.accent];
    const barBaseY = barY + 62;
    barColors.forEach((col, i) => {
      const bh = 16 + i * 11;
      const bx = innerX + i * 32;
      pushRect(bx, barBaseY - bh, bx + 20, barBaseY, col);
    });
    pushText(innerX + 186, barY + 12, "RELEASE MOMENTUM INDEX", monoFont, 13, pal.accent);
    pushText(innerX + 186, barY + 34, cleanCta || "MIDNIGHT GLOBAL DSP INGESTION", displayFont, isSquare ? 18 : 22, pal.ink);

    if (!isSquare) {
      const specY = barBaseY + (isTall ? 68 : 42);
      const specH = isTall ? 118 : 88;
      pushRect(innerX, specY, innerR, specY + specH, pal.card, pal.border, 1.5, 6);
      const colW = Math.floor(innerW / 3);
      pushLine(innerX + colW, specY + 16, innerX + colW, specY + specH - 16, pal.borderSubtle, 1);
      pushLine(innerX + colW * 2, specY + 16, innerX + colW * 2, specY + specH - 16, pal.borderSubtle, 1);
      pushText(innerX + 24, specY + 20, "DROP DATE", monoFont, 11, pal.dim);
      pushText(innerX + 24, specY + 42, cleanDate, displayFont, 19, pal.ink);
      pushText(innerX + colW + 24, specY + 20, "WINDOW", monoFont, 11, pal.dim);
      pushText(innerX + colW + 24, specY + 42, "00:00 LOCAL", displayFont, 19, pal.ink);
      pushText(innerX + colW * 2 + 24, specY + 20, "STATUS", monoFont, 11, pal.dim);
      pushText(innerX + colW * 2 + 24, specY + 42, cleanCta || "PRE-SAVE LIVE", displayFont, 19, pal.accent);
    }

    if (isTall) {
      pushFiveStageAxis(footerTop - 78, ["RELEASE", "PROMOTE"]);
    }

    drawFooter("LOCK YOUR PRE-SAVE // TURN ON DROP NIGHT NOTIFICATIONS", "04 / 05");
  } else if (key === "pre_save_24h_reminder") {
    const topY = headerBottom + (isTall ? 52 : isSquare ? 28 : 40);
    pushText(innerX, topY, "05 // FINAL PRE-SAVE CALL  ·  24 HOURS REMAINING", monoFont, 14, pal.accent);
    pushCircle(innerX + 10, topY + (isTall ? 58 : 48), 9, pal.accent);
    pushText(
      innerX + 30,
      topY + 28,
      cleanHeadline && cleanHeadline.length <= 34 ? cleanHeadline.toUpperCase() : "DROPS TONIGHT AT MIDNIGHT",
      displayFont,
      isTall ? 52 : isSquare ? 38 : 44,
      pal.ink
    );
    pushText(
      innerX,
      topY + (isTall ? 94 : 80),
      `${cleanTitle}  ·  ${cleanArtist}  ·  ${cleanGenre}`,
      bodyFont,
      isSquare ? 18 : 20,
      pal.muted
    );

    const artSize = isTall ? 550 : isSquare ? 380 : 460;
    const artX = innerX + (isTall ? 20 : 10);
    const artY = topY + (isTall ? 156 : isSquare ? 116 : 138);
    const discR = Math.round(artSize * 0.45);
    const discCx = artX + artSize + Math.round(artSize * 0.14);
    const discCy = artY + Math.round(artSize / 2);

    pushCircle(discCx, discCy, discR + 24, "none", pal.borderSubtle, 1, "6 8");
    pushVinylDisc(discCx, discCy, discR);
    pushCoverArt(artX, artY, artSize, artSize, pal.coverBorder, 2.5);

    const ctaY = artY + artSize + (isTall ? 60 : isSquare ? 28 : 42);
    const ctaH = isTall ? 136 : isSquare ? 94 : 112;
    const ctaBtnText = cleanCta || "PRE-SAVE NOW";
    const ctaBtnW = Math.max(216, Math.min(288, Math.round(ctaBtnText.length * 11.5 + 48)));
    const ctaTextOffsetX = Math.max(14, Math.round((ctaBtnW - ctaBtnText.length * 10.4) / 2));
    pushRect(innerX, ctaY, innerR, ctaY + ctaH, pal.card, pal.accent, 2, 6);
    pushRect(innerX + 24, ctaY + Math.round((ctaH - 46) / 2), innerX + 24 + ctaBtnW, ctaY + Math.round((ctaH + 46) / 2), pal.accent, "none", 0, 5);
    pushText(
      innerX + 24 + ctaTextOffsetX,
      ctaY + Math.round((ctaH - 18) / 2),
      ctaBtnText,
      displayFont,
      18,
      pal.accentInk
    );
    const ctaMetaX = innerX + 24 + ctaBtnW + 24;
    pushText(
      ctaMetaX,
      ctaY + Math.round(ctaH * 0.28),
      `AUTO-ADDS TO LIBRARY  //  ${cleanDate}`,
      monoFont,
      isSquare ? 12 : 14,
      pal.ink
    );
    pushText(
      ctaMetaX,
      ctaY + Math.round(ctaH * 0.56),
      "Spotify  ·  Apple Music  ·  Boomplay  ·  Audiomack",
      bodyFont,
      isSquare ? 14 : 16,
      pal.muted
    );

    if (isTall) {
      const midY = ctaY + ctaH + 108;
      pushText(innerX, midY - 62, "24H COUNTDOWN PULSE", monoFont, 12, pal.accent);
      pushRightText(pad + 40, midY - 62, "00:00 LOCAL RELEASE", monoFont, 12, pal.muted);
      pushWaveform(
        innerX,
        midY,
        24,
        14,
        Math.round((innerW - 24 * 14) / 23),
        38,
        18,
        23
      );
    }

    pushFiveStageAxis(footerTop - (isTall ? 92 : isSquare ? 72 : 84), ["RELEASE", "GROW"]);

    drawFooter("FINAL HOURS // AUTO-ADDS TO SPOTIFY & APPLE MUSIC AT 00:00", "05 / 05");
  } else {
    const topY = headerBottom + 44;
    pushText(innerX, topY, "PRE-RELEASE CAMPAIGN ROLLOUT", monoFont, 14, pal.accent);
    pushText(innerX, topY + 28, cleanTitle, displayFont, 44, pal.ink);
    const artSize = isTall ? 520 : 420;
    const artX = Math.round((w - artSize) / 2);
    const artY = topY + 110;
    pushCoverArt(artX, artY, artSize, artSize, pal.coverBorder, 2.5);
    pushFiveStageAxis(footerTop - 84, ["RELEASE"]);
    drawFooter("KEEDOHUB // PRE-RELEASE DESIGN KIT", cleanOffset);
  }

  args.push("-strip", "png:-");
  return { args, w, h, primary, accent };
}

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
  const effectiveTheme: CampaignThemeMode = input.themeMode || "dna";
  const fallbackPrimary =
    effectiveTheme === "obsidian"
      ? "#080808"
      : effectiveTheme === "ivory"
      ? "#F5F0E6"
      : sig?.themeMode === "light"
      ? "#FAF8F5"
      : "#18181B";
  const fallbackSecondary =
    effectiveTheme === "obsidian"
      ? "#141418"
      : effectiveTheme === "ivory"
      ? "#EAE4D9"
      : sig?.themeMode === "light"
      ? "#EDE8DF"
      : "#27272A";
  const primary =
    effectiveTheme === "obsidian"
      ? "#080808"
      : effectiveTheme === "ivory"
      ? "#F5F0E6"
      : normalizeHexColor(input.primaryColor, fallbackPrimary);
  const secondary =
    effectiveTheme === "obsidian"
      ? "#141418"
      : effectiveTheme === "ivory"
      ? "#EAE4D9"
      : normalizeHexColor(input.secondaryColor, fallbackSecondary);
  const isLight =
    effectiveTheme === "obsidian"
      ? false
      : effectiveTheme === "ivory"
      ? true
      : isHexLightColor(primary);
  const accent = normalizeHexColor(input.accentColor, "#FF1E1E");
  const inkPrimary =
    effectiveTheme === "obsidian"
      ? "#F1EEE7"
      : effectiveTheme === "ivory"
      ? "#121216"
      : isLight
      ? "#111318"
      : "#FFFFFF";
  const inkSecondary =
    effectiveTheme === "obsidian"
      ? "#D4D4D8"
      : effectiveTheme === "ivory"
      ? "#44403C"
      : isLight
      ? "#374151"
      : "#D4D4D8";
  const inkMuted =
    effectiveTheme === "obsidian"
      ? "#A1A1AA"
      : effectiveTheme === "ivory"
      ? "#78716C"
      : isLight
      ? "#6B7280"
      : "#A1A1AA";
  const hairline = isLight ? "rgba(17,19,24,0.16)" : "rgba(255,255,255,0.16)";
  const motifFillSoft = isLight ? "rgba(17,19,24,0.045)" : "rgba(255,255,255,0.045)";
  const motifStrokeSoft = isLight ? "rgba(17,19,24,0.09)" : "rgba(255,255,255,0.08)";
  const bottomScrim = isLight ? "rgba(250,248,245,0.62)" : "rgba(9,9,11,0.34)";
  const pillInk = hexLuminance(accent) > 0.56 ? "#111318" : "#FFFFFF";
  const displayFont = sig?.displayFont || "Liberation-Sans-Narrow-Bold";
  const bodyFont = sig?.bodyFont || "Liberation-Sans-Narrow";
  const monoFont = sig?.monoFont || "JetBrains-Mono-Bold";

  // When rendering any Pre-Release deliverable, route to the bespoke vector music design kit
  const isPreRelease =
    input.stageLabel.toLowerCase().includes("pre") ||
    input.deliverableKey === "release_date_announcement" ||
    input.deliverableKey === "dsp_curator_pitch_pack" ||
    input.deliverableKey === "teaser_reel_storyboard_1" ||
    input.deliverableKey === "countdown_7day_story" ||
    input.deliverableKey === "pre_save_24h_reminder";

  if (isPreRelease) {
    return buildPreReleaseMusicVectorArgs(input, w, h, displayFont, monoFont, bodyFont);
  }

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

function sanitizeRenderOverrides(
  raw?: CampaignVariantRenderOverrides
): CampaignVariantRenderOverrides {
  if (!raw || typeof raw !== "object") return {};
  const themeMode: CampaignThemeMode | undefined =
    raw.themeMode === "dna" || raw.themeMode === "obsidian" || raw.themeMode === "ivory"
      ? raw.themeMode
      : undefined;
  const accentColor = safeOptionalHex(raw.accentColor);
  const primaryColor = safeOptionalHex(raw.primaryColor);
  const headline =
    typeof raw.headline === "string" && raw.headline.trim().length > 0
      ? cleanGraphicText(raw.headline.trim(), 96)
      : undefined;
  const releaseDate =
    typeof raw.releaseDate === "string" && raw.releaseDate.trim().length > 0
      ? cleanGraphicText(raw.releaseDate.trim(), 32)
      : undefined;
  const cta =
    typeof raw.cta === "string" && raw.cta.trim().length > 0
      ? cleanGraphicText(raw.cta.trim(), 36)
      : undefined;
  return { themeMode, accentColor, primaryColor, headline, releaseDate, cta };
}

function buildArtboardInputForVariant(params: {
  release: ReleaseRecord;
  deliverable: CampaignDeliverableRecord;
  variantId?: string;
  variantRatio?: string;
  overrides?: CampaignVariantRenderOverrides;
}): {
  input: ArtboardRenderInput;
  variantLabel: string;
  width: number;
  height: number;
} {
  const pkg = params.release.campaignPackage as ReleaseCampaignPackageRecord | undefined;
  const palette = pkg?.contextBrief?.visualPalette || ["#18181B", "#27272A", "#FF1E1E"];
  const normalizedVariants = ensureStandardPlatformVariants(
    params.deliverable.key,
    params.deliverable.platformVariants
  );
  let variant = params.variantId
    ? normalizedVariants.find((v) => v.id === params.variantId)
    : undefined;
  if (!variant && params.variantRatio) {
    variant = normalizedVariants.find((v) => v.aspectRatio === params.variantRatio);
  }
  const targetWidth = variant?.width || params.deliverable.primaryDimensions.width;
  const targetHeight = variant?.height || params.deliverable.primaryDimensions.height;
  const variantLabel = variant
    ? `${variant.platform.toLowerCase().replace(/\s+/g, "_")}_${variant.width}x${variant.height}`
    : `${targetWidth}x${targetHeight}`;

  const cleanOverrides = sanitizeRenderOverrides(params.overrides);
  const coverPath = resolveVerifiedCoverPath(params.release.coverUrl, params.release);

  return {
    variantLabel,
    width: targetWidth,
    height: targetHeight,
    input: {
      width: targetWidth,
      height: targetHeight,
      deliverableKey: params.deliverable.key,
      primaryColor: cleanOverrides.primaryColor || palette[0] || "#18181B",
      secondaryColor: palette[1] || "#27272A",
      accentColor: cleanOverrides.accentColor || palette[2] || "#FF1E1E",
      stageLabel: params.deliverable.stage.replace(/_/g, " "),
      offsetLabel: params.deliverable.offsetLabel,
      releaseTitle: params.release.title,
      artistName: pkg?.artistName || params.release.artistName || "Artist",
      headline: cleanOverrides.headline || params.deliverable.headline,
      subline: params.deliverable.subline,
      releaseDate: cleanOverrides.releaseDate || params.release.releaseDate,
      genre: params.release.genre || "Contemporary",
      compositionFamilyId: params.deliverable.compositionFamilyId,
      versionNumber: params.deliverable.versionNumber,
      deliveryNature: params.deliverable.deliveryNature,
      coverPath,
      styleSignature: pkg?.contextBrief?.styleSignature,
      themeMode: cleanOverrides.themeMode,
      ctaText: cleanOverrides.cta || params.deliverable.cta,
    },
  };
}

export function renderCampaignVariantPngBuffer(params: {
  release: ReleaseRecord;
  deliverable: CampaignDeliverableRecord;
  variantId?: string;
  overrides?: CampaignVariantRenderOverrides;
}): {
  buffer: Buffer;
  width: number;
  height: number;
  variantLabel: string;
  rendererUsed: "imagemagick_native" | "node_png_fallback";
} {
  const { input, variantLabel } = buildArtboardInputForVariant(params);
  const rendered = renderArtboardPngBuffer(input);

  return {
    buffer: rendered.buffer,
    width: rendered.width,
    height: rendered.height,
    variantLabel,
    rendererUsed: rendered.rendererUsed,
  };
}

export async function buildCampaignZipBuffer(params: {
  release: ReleaseRecord;
  deliverables: CampaignDeliverableRecord[];
  stageLabel?: string;
  variantRatio?: string;
  includeAllFormats?: boolean;
  overrides?: CampaignVariantRenderOverrides;
}): Promise<{
  buffer: Buffer;
  filename: string;
  fileCount: number;
}> {
  const pkg = params.release.campaignPackage as ReleaseCampaignPackageRecord | undefined;
  const artistName = pkg?.artistName || params.release.artistName || "Artist";
  const releaseTitle = pkg?.releaseTitle || params.release.title || "Release";
  const safeSlug = `${releaseTitle}_${params.stageLabel || "full_kit"}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "campaign_kit";

  const zip = new JSZip();
  const rootFolder = zip.folder(safeSlug) || zip;
  const cleanOverrides = sanitizeRenderOverrides(params.overrides);
  const manifestLines: string[] = [
    `KEEDOHUB RELEASE CAMPAIGN PACK`,
    `==============================`,
    `Release: ${releaseTitle}`,
    `Artist: ${artistName}`,
    `Scope: ${params.stageLabel || "All Deliverables"}`,
    `Theme: ${(cleanOverrides.themeMode || "dna").toUpperCase()}`,
    ...(cleanOverrides.accentColor ? [`Accent Override: ${cleanOverrides.accentColor}`] : []),
    ...(cleanOverrides.releaseDate ? [`Release Date Override: ${cleanOverrides.releaseDate}`] : []),
    `Included Deliverables: ${params.deliverables.length}`,
    ``,
    `CONTENTS:`,
  ];

  let fileCount = 0;
  const validRatios = new Set(["4:5", "1:1", "9:16"]);
  const selectedRatio =
    params.variantRatio && validRatios.has(params.variantRatio)
      ? params.variantRatio
      : undefined;

  for (const d of params.deliverables) {
    const safeKey = d.key.replace(/[^a-zA-Z0-9_-]/g, "_");
    const stageDir = d.stage.replace(/[^a-zA-Z0-9_-]/g, "_");
    const itemFolder = rootFolder.folder(`${stageDir}/${safeKey}`) || rootFolder;
    const normalizedVariants = ensureStandardPlatformVariants(d.key, d.platformVariants);
    const targetVariants = params.includeAllFormats
      ? normalizedVariants
      : selectedRatio
      ? normalizedVariants.filter((v) => v.aspectRatio === selectedRatio).slice(0, 1)
      : normalizedVariants.slice(0, 1);

    const renderedPngs = await Promise.all(
      (targetVariants.length > 0 ? targetVariants : [normalizedVariants[0]]).map(async (variant) => {
        const { input, variantLabel } = buildArtboardInputForVariant({
          release: params.release,
          deliverable: d,
          variantId: variant?.id,
          overrides: cleanOverrides,
        });
        const rendered = await renderArtboardPngBufferAsync(input);
        return { variantLabel, buffer: rendered.buffer };
      })
    );

    for (const png of renderedPngs) {
      itemFolder.file(`${safeKey}_${png.variantLabel}.png`, png.buffer);
      fileCount += 1;
    }

    const txtBrief = buildCampaignDeliverableTextExport(
      { ...d, platformVariants: normalizedVariants },
      releaseTitle,
      artistName
    );
    itemFolder.file(`${safeKey}_brief.txt`, txtBrief);
    fileCount += 1;

    manifestLines.push(
      `- [${d.stageLabel}] ${d.title} (${renderedPngs.length} PNG + 1 brief TXT)`
    );
  }

  rootFolder.file("README.txt", manifestLines.join("\n"));
  fileCount += 1;

  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  return {
    buffer,
    filename: `${safeSlug}.zip`,
    fileCount,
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
  const vi = (artistDNA?.visualIdentity && typeof artistDNA.visualIdentity === "object"
    ? artistDNA.visualIdentity
    : prefs?.visualIdentity && typeof prefs.visualIdentity === "object"
    ? prefs.visualIdentity
    : null) as Record<string, any> | null;

  if (!artistDNA?.genre && !release.genre) missingDnaFields.push("genre");
  if (!artistDNA?.visualDirection && !prefs?.preferredVisualDirection && !vi?.directionSummary) missingDnaFields.push("visualDirection");
  if (!prefs?.preferredColours?.primary && !prefs?.preferredColours?.accent && !vi?.colorPalette?.primary) missingDnaFields.push("preferredColours");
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
    vi?.visualMood,
    vi?.directionSummary,
    ...(Array.isArray(vi?.imageryRules) ? vi.imageryRules : []),
    artistDNA?.visualDirection,
    prefs?.preferredVisualDirection,
    artistDNA?.soundDescription,
  ]
    .filter(Boolean)
    .join(" ");

  const rawThemeMode = prefs?.themeMode || vi?.themeMode;
  const themeMode =
    rawThemeMode === "light" || rawThemeMode === "dark" ? rawThemeMode : "auto";
  const rawTypoMood = prefs?.typographyMood || vi?.typographyDirection?.mood;
  const typographyMood =
    typeof rawTypoMood === "string"
      ? (rawTypoMood as StyleTypographyMood)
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
          : release.visualDirectionOverride?.visualMood || vi?.visualMood,
    themeMode,
    typographyMood,
    customPrimary: vi?.colorPalette?.primary || prefs?.preferredColours?.primary || prefs?.brandColors?.[0],
    customSecondary: vi?.colorPalette?.secondary || prefs?.preferredColours?.secondary || prefs?.brandColors?.[1],
    customAccent: vi?.colorPalette?.accent || prefs?.preferredColours?.accent || prefs?.brandColors?.[2],
    seedOffset: typeof remixSeed === "number" && Number.isFinite(remixSeed) ? remixSeed : 0,
  });

  const avoidRaw = [
    ...(Array.isArray(vi?.avoidRules) ? vi.avoidRules : []),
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

  const promoResults = await mapWithConcurrency(
    PROMO_PACK_TEMPLATES,
    4,
    async (tpl) => {
      const prev = params.existingPromoPack?.posts.find((p) => p.key === tpl.key);
      const localMissing: Array<keyof PromoPackDetails> = [];
      for (const fKey of tpl.requiredRealOrPlaceholderFields) {
        if (!String(params.details[fKey] || "").trim()) {
          localMissing.push(fKey);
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

      return {
        localMissing,
        tile: {
          index: tpl.index,
          key: tpl.key,
          title: tpl.title,
          compositionDirection: tpl.compositionDirection,
          hasPlaceholders: renderRes.missingPlaceholders.length > 0,
          pngBuffer: renderRes.buffer,
        },
        post: {
          index: tpl.index,
          id: tpl.id,
          key: tpl.key,
          title: tpl.title,
          creativePurpose: tpl.creativePurpose,
          compositionFamilyId: tpl.compositionFamilyId,
          compositionDirection: tpl.compositionDirection,
          artDirectionNotes: tpl.artDirectionNotes,
          width: 1080 as const,
          height: 1080 as const,
          aspectRatio: "1:1" as const,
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
        } satisfies PromoPackPostRecord,
      };
    }
  );

  const posts: PromoPackPostRecord[] = [];
  for (const r of promoResults) {
    for (const fKey of r.localMissing) missingFieldSet.add(fKey);
    renderedPostTiles.push(r.tile);
    posts.push(r.post);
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
    const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl, release);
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

    const aiCopyPromise: Promise<{
      aiUsed: boolean;
      fallbackUsed: boolean;
      modelUsed?: string;
      headlineHooks?: Record<string, string>;
      note?: string;
    }> =
      params.runAiCopyEnrichment === false
        ? Promise.resolve({
            aiUsed: false,
            fallbackUsed: true,
            note: "Deterministic synthesis selected.",
          })
        : Promise.race([
            maybeEnrichCopyWithGemini({
              artistName,
              release,
              sonicDirection: artistDNA?.soundDescription || genre,
              visualMood: artistDNA?.visualDirection || recommendedCompositionName,
            }),
            new Promise<{
              aiUsed: boolean;
              fallbackUsed: boolean;
              note: string;
            }>((resolve) =>
              setTimeout(
                () =>
                  resolve({
                    aiUsed: false,
                    fallbackUsed: true,
                    note: "Deterministic copy fallback used after Gemini timeout.",
                  }),
                8000
              )
            ),
          ]);

    run = db.updateBrainExecutionRun(run.id, {
      currentStage: "asset_execution",
      stageLogs: [
        ...(run.stageLogs || []),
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

    const ffmpegReady = isFfmpegAvailable();

    const [aiCopy, renderedGroups, promoPack] = await Promise.all([
      aiCopyPromise,
      mapWithConcurrency(CAMPAIGN_TEMPLATES, 4, async (tpl): Promise<CampaignDeliverableRecord[]> => {
        const scheduledDate = addDaysToIsoDate(release.releaseDate, tpl.dayOffset) || release.releaseDate;
        const offsetLabel = resolveOffsetLabel(tpl.dayOffset);
        const stageSmartLinkUrl = resolveSmartLink(release, tpl.stage);

        if (tpl.deliverableKind === "carousel") {
          const slideDefs = [
            { slideNum: 1, slideRole: "hook" as const, titleMod: "Slide 1/3: Sonic Inspiration & Roots", headlineSub: "Sonic Roots & Inspiration" },
            { slideNum: 2, slideRole: "narrative" as const, titleMod: "Slide 2/3: Studio Narrative & Mood", headlineSub: "Studio Process & Mood" },
            { slideNum: 3, slideRole: "payoff" as const, titleMod: "Slide 3/3: Pre-Save & Call to Action", headlineSub: "Pre-Save & Action" },
          ];
          return Promise.all(
            slideDefs.map(async (sd): Promise<CampaignDeliverableRecord> => {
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

              return {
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
                aiMetadata: { aiAssisted: false, fallbackUsed: true },
                artistStatus: "not_started",
              };
            })
          );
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

        const copyResult = buildDeterministicCaptionAndHashtags({
          template: tpl,
          release,
          artistName,
          genre,
          smartLinkUrl: stageSmartLinkUrl,
          headline,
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
          if (verifiedCoverPath && videoEligibility.rightsCleared && videoEligibility.audioPath && ffmpegReady) {
            const vidRes = await renderVideoDeliverableMp4Async({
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
            : tpl.executionMode === "ai_image_or_copy"
            ? "AI-Assisted Concept + Deterministic Render"
            : "Deterministic Template Master Render";

        return [
          {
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
            generationModel: "deterministic_engine_v2",
            aiMetadata: {
              aiAssisted: false,
              fallbackUsed: true,
            },
            artistStatus: "not_started",
          },
        ];
      }),
      buildPromoPackForReleaseAsync({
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
      }),
    ]);

    const deliverables: CampaignDeliverableRecord[] = renderedGroups.flat();

    // Apply Gemini-enriched headline hooks & provenance once parallel copy completes
    for (const deliv of deliverables) {
      if (deliv.carouselSlide) continue;
      const aiHookOverride = aiCopy.headlineHooks?.[deliv.key];
      if (aiHookOverride) {
        const tpl = getCampaignTemplateByKey(deliv.key);
        if (tpl) {
          const enriched = buildDeterministicCaptionAndHashtags({
            template: tpl,
            release,
            artistName,
            genre,
            smartLinkUrl: deliv.smartLinkUrl,
            headline: `${deliv.headline} (${String(aiHookOverride).slice(0, 72)})`,
            subline: deliv.subline,
            lyricExcerpt,
            sonicDirection: artistDNA?.soundDescription,
          });
          deliv.caption = enriched.caption;
          deliv.hashtags = enriched.hashtags;
        }
      }
      if (deliv.executionMode === "ai_image_or_copy" && deliv.deliveryNature !== "storyboard_and_visual_frame") {
        deliv.provenanceLabel = aiCopy.aiUsed
          ? "AI-Assisted Concept + Deterministic Render"
          : "Deterministic Template Master Render";
      }
      deliv.generationModel = aiCopy.aiUsed ? aiCopy.modelUsed : "deterministic_engine_v2";
      deliv.aiMetadata = {
        aiAssisted: deliv.executionMode === "ai_image_or_copy" && aiCopy.aiUsed,
        fallbackUsed: !aiCopy.aiUsed,
        note: aiCopy.note,
      };
    }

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
      ],
    });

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
    const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl, release);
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
    platformVariants: ensureStandardPlatformVariants(d.key, d.platformVariants),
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
  const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl, release);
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
    const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl, release);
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

