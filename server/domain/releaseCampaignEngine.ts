import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { execFile, spawnSync } from "child_process";
import { promisify } from "util";
import zlib from "zlib";
import JSZip from "jszip";
import { jsPDF } from "jspdf";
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
import {
  AudioSectionPreset,
  ImageCropMode,
  MotionPreset,
  isFfmpegAvailable,
  normalizeAudioSection,
  normalizeImageCropMode,
  normalizeMotionPreset,
  probeAudioDurationAsync,
  probeAudioDurationSync,
  renderVideoDeliverableMp4Async,
} from "../audio/videoRenderer.js";
import {
  renderCampaignArtboardAsync,
  renderCampaignArtboardSync,
  type StageArtboardContext,
} from "./stageArtboardBuilders.js";
import { resolveConfinedAudioPath } from "../audio/audioStorage.js";
import { addDaysToIsoDate } from "./artistReleaseOS.js";
import { evaluateBriefDirection } from "../ai/creativeIntelligenceService.js";
import {
  buildRolloutSchedule,
  formatPlatformCaptionPack,
  isAfterReleaseDayDeliverable,
  resolveCanonicalReleaseLinks,
} from "../../src/utils/releaseOperations";
import {
  CAMPAIGN_RENDER_REVISION,
  CAMPAIGN_STAGE_META,
  CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
  CAMPAIGN_TEMPLATES,
  CampaignDeliverableTemplate,
  CampaignDeliveryNature,
  CampaignPlatformVariantSpec,
  CampaignStage,
  CampaignTemplateSuiteId,
  PROMO_PACK_DETAILS_FIELD_LABELS,
  PROMO_PACK_LIBRARY_VERSION,
  PROMO_PACK_TEMPLATES,
  PromoPackDetails,
  PromoPackPostKey,
  PromoPackPostTemplate,
  ensureStandardPlatformVariants,
  getCampaignTemplateByKey,
  getCampaignTemplateSuiteMeta,
  getCampaignTemplatesForSuite,
  getPromoPackTemplateByKey,
  normalizeCampaignTemplateSuiteId,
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
import { promoteCampaignMediaRetention } from "../audio/campaignObjectStorage.js";
import {
  recordCampaignSelectionUsage,
  selectCampaignDesignDirection,
  type CampaignObjective,
} from "./templateSelectionIntelligence.js";
import type { DesignMasterFamilyId } from "./designMasterRegistry.js";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance.js";
import { resolveArtworkDirections, type IllustratedVisualDirection } from "../ai/illustratedArtworkEngine.js";
import {
  buildIntelligentPromoPostCopy,
  extractArtistCaptionIntelligenceContext,
  scrubCaptionAvoidTerms,
  selectBestNonRepetitiveCaption,
  type ArtistCaptionIntelligenceContext,
  type CaptionCandidateOption,
} from "./creativeIntelligence.js";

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
  designMasterId?: string;
  designMasterVersion?: string;
  designFamily?: DesignMasterFamilyId;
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
  videoWidth?: number;
  videoHeight?: number;
  videoDurationSeconds?: number;
  videoSizeBytes?: number;
  audioSection?: AudioSectionPreset;
  audioStartSeconds?: number;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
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
  postedAt?: string;
  sequenceIndex?: number;
  sequenceTotal?: number;
  sequenceState?: "posted" | "unlocked" | "locked";
  sequenceUnlocked?: boolean;
  prerequisiteDeliverableKey?: string;
  prerequisiteDeliverableTitle?: string;
  dailyPaceLocked?: boolean;
  canMarkPostedToday?: boolean;
  nextPostEligibleDate?: string | null;
  dailyPaceReason?: string;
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
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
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
  videoStatus?: "rendered_mp4" | "poster_only";
  videoHasAudio?: boolean;
  videoPreviewUrl?: string;
  videoWidth?: number;
  videoHeight?: number;
  videoDurationSeconds?: number;
  videoSizeBytes?: number;
  audioSection?: AudioSectionPreset;
  audioStartSeconds?: number;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
  caption?: string;
  cta?: string;
  hashtags?: string[];
  platformCaptions?: Record<string, string>;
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
  templateSuiteId?: CampaignTemplateSuiteId;
  templateSuiteName?: string;
  templateLibraryVersion: string;
  renderRevision?: string;
  status: ReleaseCampaignPackageStatus;
  executionRunId: string;
  campaignSpanDays: number;
  earliestScheduledDate: string;
  latestScheduledDate: string;
  coverAnchored: boolean;
  creativeIdentityVersionId?: string;
  creativeIdentityVersionNumber?: number;
  creativeIdentityDirectionName?: string;
  dnaCompletenessScore: number;
  missingDnaFields: string[];
  honestReadinessNotes: string[];
  contextBrief: {
    summary: string;
    sonicDirection: string;
    visualPalette: string[];
    compositionDirection: string;
    memorySignalsUsed: string[];
    creativeIdentityVersionId?: string;
    creativeIdentityVersionNumber?: number;
    creativeIdentityDirectionName?: string;
    visualIdentitySource?: "approved" | "selected_style" | "custom_dna" | "genre_default";
    visualIdentityDirectionId?: string;
    visualIdentityDirectionName?: string;
    visualIdentityPalette?: {
      primary: string;
      secondary: string;
      accent: string;
      canvas: string;
      ink: string;
    };
    visualIdentityTypography?: {
      headingFont: string;
      bodyFont: string;
      mood?: string;
    };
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
  templateIntelligence?: {
    decisionId: string;
    selectedFamily: DesignMasterFamilyId;
    selectedFamilyName: string;
    leadMasterId: string;
    leadMasterName: string;
    leadMasterVersion: string;
    selectionMode: "intelligent_auto" | "admin_override" | "manual";
    identityStatus: "approved" | "fallback_no_approved_identity";
    identityNotice: string;
    avoidedFamilies: DesignMasterFamilyId[];
    avoidedTemplateIds: string[];
    rationale: string[];
    deterministicSignature: string;
    decidedAt: string;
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
  const cleaned = String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace > Math.floor(maxLen * 0.55)) {
    return slice.slice(0, lastSpace).replace(/[,;:\s—–-]+$/g, "").trim();
  }
  return slice.trim();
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

const dataUriCoverCache = new Map<string, string>();

function materializeDataUriCoverPath(
  dataUri: string,
  releaseOrWorkspaceId?: ReleaseRecord | string | null
): string | null {
  const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUri.trim());
  if (!match) return null;
  const rawB64 = match[2].replace(/\s+/g, "");
  if (rawB64.length < 32 || rawB64.length > 16 * 1024 * 1024) return null;

  const hash = crypto.createHash("sha256").update(rawB64).digest("hex").slice(0, 24);
  const cached = dataUriCoverCache.get(hash);
  if (cached && fs.existsSync(cached)) return cached;

  try {
    const buf = Buffer.from(rawB64, "base64");
    const inspected = inspectCoverImageBuffer(buf);
    if (!inspected.ok || !inspected.format) return null;
    const ext = inspected.format === "JPEG" ? ".jpg" : inspected.format === "WEBP" ? ".webp" : ".png";
    const wsId =
      typeof releaseOrWorkspaceId === "string"
        ? releaseOrWorkspaceId
        : releaseOrWorkspaceId?.workspaceId || "ws";
    const relId =
      typeof releaseOrWorkspaceId === "object" && releaseOrWorkspaceId?.id
        ? releaseOrWorkspaceId.id
        : "cover";
    const stored = storeCoverImageBuffer({
      workspaceId: wsId,
      releaseId: `${relId}_src_${hash.slice(0, 8)}`,
      ext,
      buffer: buf,
    });
    const fullPath = resolveStoredCoverPath(stored.storageKey);
    if (fullPath && fs.existsSync(fullPath)) {
      dataUriCoverCache.set(hash, fullPath);
      if (dataUriCoverCache.size > 32) {
        const oldest = dataUriCoverCache.keys().next().value;
        if (oldest) dataUriCoverCache.delete(oldest);
      }
      return fullPath;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveVerifiedCoverPath(
  coverUrl?: string | null,
  releaseOrWorkspaceId?: ReleaseRecord | string | null
): string | null {
  if (coverUrl && typeof coverUrl === "string") {
    const trimmed = coverUrl.trim();
    if (trimmed.startsWith("data:image/")) {
      const materialized = materializeDataUriCoverPath(trimmed, releaseOrWorkspaceId);
      if (materialized) return materialized;
    } else if (trimmed.startsWith("/uploads/covers/")) {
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
  const generatedUrls = new Set<string>();
  const existingPkg = release.campaignPackage as ReleaseCampaignPackageRecord | undefined;
  if (existingPkg) {
    for (const d of existingPkg.deliverables || []) {
      if (d.visualPreviewUrl) generatedUrls.add(d.visualPreviewUrl);
    }
    for (const p of existingPkg.promoPack?.posts || []) {
      if (p.visualPreviewUrl) generatedUrls.add(p.visualPreviewUrl);
    }
    if (existingPkg.promoPack?.contactSheetUrl) {
      generatedUrls.add(existingPkg.promoPack.contactSheetUrl);
    }
  }
  const releaseOutputPattern = new RegExp(`^/uploads/covers/${workspaceId.replace(/[^a-zA-Z0-9_-]/g, "_")}_${release.id.replace(/[^a-zA-Z0-9_-]/g, "_")}_[a-f0-9]{20,}\\.png$`, "i");

  const assets = db.getAssets(workspaceId);
  for (const a of assets) {
    const url = a.url || "";
    const isGeneratedCampaignAsset =
      generatedUrls.has(url) ||
      releaseOutputPattern.test(url) ||
      (Array.isArray(a.tags) &&
        a.tags.some((t) =>
          ["campaign-pack", "promo-pack", "campaign-deliverable", "contact-sheet"].includes(
            String(t).toLowerCase()
          )
        ));
    if (isGeneratedCampaignAsset) continue;
    if (
      (a.category === "image" || a.category === "artwork" || a.tags?.includes("press-photo")) &&
      url.startsWith("/uploads/covers/") &&
      url !== release.coverUrl
    ) {
      candidateUrls.push(url);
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
  artistPhotoPath?: string | null;
  songStory?: string;
  lyrics?: string;
  smartLink?: string;
  producer?: string;
  releaseType?: string;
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

  const rawPrimary =
    safeOptionalHex(input.styleSignature?.bgHex) ||
    safeOptionalHex(input.primaryColor) ||
    safeOptionalHex(input.styleSignature?.primaryHex) ||
    "#0E0E14";
  const isLight = input.styleSignature?.themeMode === "light" || isHexLightColor(rawPrimary);
  if (isLight) {
    const lightBase = isHexLightColor(rawPrimary) ? rawPrimary : "#F5F0E6";
    return {
      isLight: true,
      canvas: lightBase,
      frame: shiftHexColor(lightBase, 6),
      card: shiftHexColor(lightBase, 14),
      cardAlt: shiftHexColor(lightBase, -8),
      border: shiftHexColor(lightBase, -34),
      borderSubtle: shiftHexColor(lightBase, -20),
      grid: shiftHexColor(lightBase, -14),
      tick: shiftHexColor(lightBase, -80),
      ink: "#111216",
      muted: "#4B505A",
      dim: "#6B7280",
      accent,
      accentInk,
      vinylBg: "#18181B",
      vinylRing: "#3F3F46",
      bar1: shiftHexColor(lightBase, -26),
      bar2: shiftHexColor(lightBase, -52),
      bar3: shiftHexColor(lightBase, -86),
      coverBorder: "#141418",
      nodeIdle: shiftHexColor(lightBase, 8),
    };
  }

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

function buildStageArtboardContext(input: ArtboardRenderInput): StageArtboardContext {
  const w = Math.max(240, Math.min(2000, Math.round(input.width)));
  const h = Math.max(240, Math.min(2400, Math.round(input.height)));
  const sig = input.styleSignature;
  const displayFont = sig?.displayFont || "Liberation-Sans-Narrow-Bold";
  const bodyFont = sig?.bodyFont || "Liberation-Sans-Narrow";
  const monoFont = sig?.monoFont || "JetBrains-Mono-Bold";
  const pal = resolveVectorPalette(input);

  return {
    deliverableKey: input.deliverableKey,
    stageLabel: input.stageLabel,
    offsetLabel: input.offsetLabel,
    releaseTitle: input.releaseTitle,
    artistName: input.artistName,
    headline: input.headline,
    subline: input.subline,
    releaseDate: input.releaseDate,
    genre: input.genre,
    ctaText: input.ctaText,
    coverPath: input.coverPath,
    artistPhotoPath: input.artistPhotoPath,
    songStory: input.songStory,
    lyrics: input.lyrics,
    smartLink: input.smartLink,
    producer: input.producer,
    releaseType: input.releaseType,
    styleSignature: input.styleSignature,
    themeMode: input.themeMode,
    secondaryColor: input.secondaryColor,
    versionNumber: input.versionNumber,
    w,
    h,
    displayFont,
    monoFont,
    bodyFont,
    pal,
    escapeMagickText,
    cleanGraphicText,
    shiftHexColor,
    wrapLines,
  };
}

function renderArtboardPngBuffer(input: ArtboardRenderInput): {
  buffer: Buffer;
  width: number;
  height: number;
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
} {
  const ctx = buildStageArtboardContext(input);
  try {
    const rendered = renderCampaignArtboardSync(ctx);
    const inspected = inspectCoverImageBuffer(rendered.buffer);
    if (inspected.ok && inspected.format === "PNG") {
      return {
        buffer: rendered.buffer,
        width: inspected.width || ctx.w,
        height: inspected.height || ctx.h,
        rendererUsed: rendered.rendererUsed,
      };
    }
  } catch {
    /* fallback below when ImageMagick binary is unavailable */
  }

  const fallbackBuf = buildMinimalSolidPng(ctx.w, ctx.h, ctx.pal.canvas, ctx.pal.accent);
  const inspectedFallback = inspectCoverImageBuffer(fallbackBuf);
  return {
    buffer: fallbackBuf,
    width: inspectedFallback.width || ctx.w,
    height: inspectedFallback.height || ctx.h,
    rendererUsed: "node_png_fallback",
  };
}

async function renderArtboardPngBufferAsync(input: ArtboardRenderInput): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
}> {
  const ctx = buildStageArtboardContext(input);
  try {
    const rendered = await renderCampaignArtboardAsync(ctx);
    const inspected = inspectCoverImageBuffer(rendered.buffer);
    if (inspected.ok && inspected.format === "PNG") {
      return {
        buffer: rendered.buffer,
        width: inspected.width || ctx.w,
        height: inspected.height || ctx.h,
        rendererUsed: rendered.rendererUsed,
      };
    }
  } catch {
    /* fallback below when ImageMagick binary is unavailable */
  }

  const fallbackBuf = buildMinimalSolidPng(ctx.w, ctx.h, ctx.pal.canvas, ctx.pal.accent);
  const inspectedFallback = inspectCoverImageBuffer(fallbackBuf);
  return {
    buffer: fallbackBuf,
    width: inspectedFallback.width || ctx.w,
    height: inspectedFallback.height || ctx.h,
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
  artistPhotoPath?: string | null;
  songStory?: string;
  lyrics?: string;
  smartLink?: string;
  producer?: string;
  releaseType?: string;
  ctaText?: string;
  styleSignature?: ArtistStyleSignature;
}): Promise<{
  url: string;
  width: number;
  height: number;
  sha256: string;
  sizeBytes: number;
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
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
    artistPhotoPath: params.artistPhotoPath,
    songStory: params.songStory,
    lyrics: params.lyrics,
    smartLink: params.smartLink,
    producer: params.producer,
    releaseType: params.releaseType,
    ctaText: params.ctaText,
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

export function buildArtboardInputForVariant(params: {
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
  const artistDNA = db.getArtistDNA(params.release.workspaceId);
  const artistPhotoPath = resolveVerifiedArtistPhotoPath(
    params.release.workspaceId,
    artistDNA,
    params.release
  );
  const hasRealLyrics = Boolean(
    params.release.lyrics?.fullText ||
      params.release.lyrics?.plainText ||
      (Array.isArray(params.release.lyrics?.lines) && params.release.lyrics.lines.length > 0)
  );
  const realLyrics = hasRealLyrics ? extractRealLyricExcerpt(params.release) : "";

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
      releaseDate: isAfterReleaseDayDeliverable(params.deliverable)
        ? ""
        : cleanOverrides.releaseDate || params.release.releaseDate,
      genre: params.release.genre || "Contemporary",
      compositionFamilyId: params.deliverable.compositionFamilyId,
      versionNumber: params.deliverable.carouselSlide?.slideIndex || params.deliverable.versionNumber,
      deliveryNature: params.deliverable.deliveryNature,
      coverPath,
      artistPhotoPath,
      songStory: params.release.songStory,
      lyrics: realLyrics,
      smartLink: params.deliverable.smartLinkUrl,
      producer: params.release.producer,
      releaseType: params.release.releaseType,
      styleSignature: pkg?.contextBrief?.styleSignature,
      themeMode: cleanOverrides.themeMode,
      ctaText: cleanOverrides.cta || params.deliverable.cta,
    },
  };
}

const VARIANT_PREVIEW_CACHE_MAX = 48;
const variantPreviewCache = new Map<
  string,
  {
    buffer: Buffer;
    width: number;
    height: number;
    variantLabel: string;
    rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
  }
>();

function buildVariantCacheKey(params: {
  release: ReleaseRecord;
  deliverable: CampaignDeliverableRecord;
  variantId?: string;
  overrides?: CampaignVariantRenderOverrides;
}): string {
  const cleanOv = sanitizeRenderOverrides(params.overrides);
  return JSON.stringify({
    v: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
    r: params.release.id,
    sha: params.deliverable.visualPreviewSha256 || "",
    k: params.deliverable.key,
    var: params.variantId || "master",
    t: cleanOv.themeMode || "dna",
    a: cleanOv.accentColor || "",
    p: cleanOv.primaryColor || "",
    h: cleanOv.headline || "",
    d: cleanOv.releaseDate || "",
    c: cleanOv.cta || "",
  });
}

export async function renderCampaignVariantPngBufferAsync(params: {
  release: ReleaseRecord;
  deliverable: CampaignDeliverableRecord;
  variantId?: string;
  overrides?: CampaignVariantRenderOverrides;
}): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
  variantLabel: string;
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
}> {
  const cacheKey = buildVariantCacheKey(params);
  const cached = variantPreviewCache.get(cacheKey);
  if (cached) {
    // Refresh LRU position
    variantPreviewCache.delete(cacheKey);
    variantPreviewCache.set(cacheKey, cached);
    return cached;
  }

  const { input, variantLabel } = buildArtboardInputForVariant(params);
  const rendered = await renderArtboardPngBufferAsync(input);
  const entry = {
    buffer: rendered.buffer,
    width: rendered.width,
    height: rendered.height,
    variantLabel,
    rendererUsed: rendered.rendererUsed,
  };
  variantPreviewCache.set(cacheKey, entry);
  if (variantPreviewCache.size > VARIANT_PREVIEW_CACHE_MAX) {
    const oldest = variantPreviewCache.keys().next().value;
    if (oldest) variantPreviewCache.delete(oldest);
  }
  return entry;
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
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
} {
  const cacheKey = buildVariantCacheKey(params);
  const cached = variantPreviewCache.get(cacheKey);
  if (cached) return cached;

  const { input, variantLabel } = buildArtboardInputForVariant(params);
  const rendered = renderArtboardPngBuffer(input);
  const entry = {
    buffer: rendered.buffer,
    width: rendered.width,
    height: rendered.height,
    variantLabel,
    rendererUsed: rendered.rendererUsed,
  };
  variantPreviewCache.set(cacheKey, entry);
  if (variantPreviewCache.size > VARIANT_PREVIEW_CACHE_MAX) {
    const oldest = variantPreviewCache.keys().next().value;
    if (oldest) variantPreviewCache.delete(oldest);
  }
  return entry;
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
  const validRatios = new Set(["1:1", "4:5", "9:16", "16:9"]);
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

    let mp4Included = false;
    if (d.videoStatus === "rendered_mp4" && d.videoPreviewUrl) {
      const mp4FileName = String(d.videoPreviewUrl).replace(/^\/uploads\/covers\//, "");
      const mp4Path = resolveStoredCoverPath(mp4FileName);
      if (mp4Path && fs.existsSync(mp4Path)) {
        itemFolder.file(`${safeKey}_motion.mp4`, fs.readFileSync(mp4Path));
        fileCount += 1;
        mp4Included = true;
      }
    }

    const pdfBrief = buildCampaignDeliverablePdfBuffer(
      { ...d, platformVariants: normalizedVariants },
      releaseTitle,
      artistName,
      cleanOverrides.accentColor || (params.release.campaignPackage as any)?.contextBrief?.visualPalette?.[2]
    );
    itemFolder.file(`${safeKey}_brief.pdf`, pdfBrief);
    fileCount += 1;

    manifestLines.push(
      `- [${d.stageLabel}] ${d.title} (${renderedPngs.length} PNG${mp4Included ? " + 1 motion MP4" : ""} + 1 brief PDF)`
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

function normalizeCampaignHex(hex?: string, fallback = ""): string {
  const clean = String(hex || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean.toUpperCase() : fallback;
}

function getCampaignHexLuminance(hex: string): number {
  const clean = normalizeCampaignHex(hex, "#171717").slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isDefaultKeedoPaletteServer(pal?: Record<string, any> | null): boolean {
  if (!pal || typeof pal !== "object") return true;
  const p = normalizeCampaignHex(pal.primary, "");
  const s = normalizeCampaignHex(pal.secondary, "");
  const a = normalizeCampaignHex(pal.accent, "");
  const c = normalizeCampaignHex(pal.canvas, "");
  const i = normalizeCampaignHex(pal.ink, "");
  if (!p && !s && !a) return true;
  return (
    (!p || p === "#171717") &&
    (!s || s === "#262626") &&
    (!a || a === "#FF1E1E") &&
    (!c || c === "#F1EEE7") &&
    (!i || i === "#080808")
  );
}

function derivePaletteFromIllustratedDirection(dir: IllustratedVisualDirection): {
  primary: string;
  secondary: string;
  accent: string;
  canvas: string;
  ink: string;
} {
  const [s0, s1, s2, s3] = dir.swatchHexes;
  const isLightFirst = getCampaignHexLuminance(s0) > 0.65;
  if (isLightFirst) {
    return {
      primary: normalizeCampaignHex(s1, "#1E293B"),
      secondary: normalizeCampaignHex(s2, "#2563EB"),
      accent: normalizeCampaignHex(s3, "#EA580C"),
      canvas: normalizeCampaignHex(s0, "#F8FAFC"),
      ink: "#111827",
    };
  }
  const hasLightNeutral4th = getCampaignHexLuminance(s3) > 0.55;
  return {
    primary: normalizeCampaignHex(s0, "#09090B"),
    secondary: normalizeCampaignHex(s2, "#3F3F46"),
    accent: normalizeCampaignHex(s1, "#B45309"),
    canvas: hasLightNeutral4th ? normalizeCampaignHex(s3, "#F4EFE6") : "#F4EFE6",
    ink: "#0B0D12",
  };
}

function mapPairingToTypography(pairing?: string): {
  headingFont: string;
  bodyFont: string;
  mood: StyleTypographyMood;
} {
  switch (pairing) {
    case "classic_serif":
      return { headingFont: "Playfair Display", bodyFont: "Lora", mood: "editorial_serif" };
    case "comic_display":
      return { headingFont: "Bricolage Grotesque", bodyFont: "Plus Jakarta Sans", mood: "brutalist_narrow" };
    case "mono_street":
      return { headingFont: "Oswald", bodyFont: "DM Sans", mood: "kinetic_club" };
    default:
      return { headingFont: "Space Grotesk", bodyFont: "Plus Jakarta Sans", mood: "swiss_clean" };
  }
}

function evaluateDnaReadiness(
  release: ReleaseRecord,
  artistDNA: (ArtistDNARecord & Record<string, any>) | null,
  verifiedCoverPath?: string | null,
  remixSeed?: number,
  pinnedCreativeIdentityVersionId?: string | null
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
  appliedCreativeIdentity: Record<string, any> | null;
  visualIdentitySource: "approved" | "selected_style" | "custom_dna" | "genre_default";
  visualIdentityDirectionId?: string;
  visualIdentityDirectionName?: string;
  visualIdentityPalette: {
    primary: string;
    secondary: string;
    accent: string;
    canvas: string;
    ink: string;
  };
  visualIdentityTypography: {
    headingFont: string;
    bodyFont: string;
    mood?: string;
  };
} {
  const missingDnaFields: string[] = [];
  const honestReadinessNotes: string[] = [];
  const prefs = artistDNA?.preferences || {};
  // Strictly resolve ONLY an explicitly approved (or campaign-pinned historical) Creative Identity.
  const vi = getApprovedCreativeIdentity(artistDNA, pinnedCreativeIdentityVersionId);
  const selectedDirectionId = String(
    vi?.visualDirectionId ||
      (artistDNA?.personalBrandSystem?.artist as { visualDirectionId?: string } | undefined)?.visualDirectionId ||
      ""
  ).trim();
  const illustratedDir = selectedDirectionId
    ? resolveArtworkDirections(null).find((d) => d.id === selectedDirectionId && d.enabled) || null
    : null;
  const savedTopColours =
    artistDNA?.preferredColours && typeof artistDNA.preferredColours === "object"
      ? artistDNA.preferredColours
      : null;
  const savedPrefColours =
    prefs?.preferredColours && typeof prefs.preferredColours === "object"
      ? prefs.preferredColours
      : null;
  const activeSavedColours = !isDefaultKeedoPaletteServer(savedTopColours)
    ? savedTopColours
    : !isDefaultKeedoPaletteServer(savedPrefColours)
      ? savedPrefColours
      : savedTopColours || savedPrefColours || null;

  const hasCustomSavedPalette = Boolean(
    activeSavedColours && !isDefaultKeedoPaletteServer(activeSavedColours)
  );
  const hasViPalette = Boolean(
    vi?.colorPalette &&
      (normalizeCampaignHex(vi.colorPalette.primary) || normalizeCampaignHex(vi.colorPalette.accent))
  );

  if (!artistDNA?.genre && !release.genre) missingDnaFields.push("genre");
  if (!artistDNA?.visualDirection && !prefs?.preferredVisualDirection && !vi?.directionSummary && !illustratedDir) {
    missingDnaFields.push("visualDirection");
  }
  if (!hasCustomSavedPalette && !hasViPalette && !illustratedDir) {
    missingDnaFields.push("preferredColours");
  }
  if (!artistDNA?.bio) missingDnaFields.push("bio");
  if (!artistDNA?.soundDescription) missingDnaFields.push("soundDescription");

  const completedChecks = 5 - missingDnaFields.length;
  const dnaCompletenessScore = Math.max(20, Math.round((completedChecks / 5) * 100));

  if (!vi) {
    honestReadinessNotes.push(
      illustratedDir
        ? `Approved Creative Identity is pending; release campaign synced to the artist's selected "${illustratedDir.name}" illustrated identity style until Studio approval.`
        : "Approved Creative Identity is pending; release campaign uses a neutral genre-matched visual reference until the artist approves a Creative Identity."
    );
  }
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

  const derivedStylePalette = illustratedDir
    ? derivePaletteFromIllustratedDirection(illustratedDir)
    : null;
  const derivedStyleFonts = illustratedDir
    ? mapPairingToTypography(illustratedDir.typographyPairing)
    : null;

  const resolvedPaletteSource = hasViPalette
    ? vi!.colorPalette
    : derivedStylePalette
      ? derivedStylePalette
      : activeSavedColours;

  const resolvedPrimary =
    normalizeCampaignHex(resolvedPaletteSource?.primary) ||
    normalizeCampaignHex(prefs?.brandColors?.[0]) ||
    undefined;
  const resolvedSecondary =
    normalizeCampaignHex(resolvedPaletteSource?.secondary) ||
    normalizeCampaignHex(prefs?.brandColors?.[1]) ||
    undefined;
  const resolvedAccent =
    normalizeCampaignHex(resolvedPaletteSource?.accent) ||
    normalizeCampaignHex(prefs?.brandColors?.[2]) ||
    undefined;
  const resolvedCanvas =
    normalizeCampaignHex(resolvedPaletteSource?.canvas) ||
    undefined;
  const resolvedInk =
    normalizeCampaignHex(resolvedPaletteSource?.ink) ||
    undefined;

  const visualIdentitySource: "approved" | "selected_style" | "custom_dna" | "genre_default" =
    vi
      ? "approved"
      : illustratedDir
        ? "selected_style"
        : hasCustomSavedPalette
          ? "custom_dna"
          : "genre_default";

  const moodContext = [
    overrideText,
    vi?.visualMood,
    vi?.directionSummary,
    ...(Array.isArray(vi?.imageryRules) ? vi.imageryRules : []),
    illustratedDir ? `${illustratedDir.name} ${illustratedDir.tagline} ${illustratedDir.visualLanguage}` : "",
    artistDNA?.visualDirection,
    prefs?.preferredVisualDirection,
    artistDNA?.soundDescription,
  ]
    .filter(Boolean)
    .join(" ");

  const rawThemeMode = vi?.themeMode || prefs?.themeMode;
  const themeMode =
    rawThemeMode === "light" || rawThemeMode === "dark"
      ? rawThemeMode
      : derivedStylePalette
        ? getCampaignHexLuminance(derivedStylePalette.primary) > 0.56
          ? "light"
          : "dark"
        : "auto";
  const rawTypoMood =
    vi?.typographyDirection?.mood ||
    prefs?.typographyMood ||
    derivedStyleFonts?.mood;
  const typographyMood =
    typeof rawTypoMood === "string"
      ? (rawTypoMood as StyleTypographyMood)
      : undefined;

  const baseStyleSignature = deriveArtistStyleSignature({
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
          : release.visualDirectionOverride?.visualMood || vi?.visualMood || illustratedDir?.name,
    themeMode,
    typographyMood,
    customPrimary: resolvedPrimary,
    customSecondary: resolvedSecondary,
    customAccent: resolvedAccent,
    seedOffset: typeof remixSeed === "number" && Number.isFinite(remixSeed) ? remixSeed : 0,
  });

  const resolvedDirectionName =
    vi?.directionName || illustratedDir?.name || undefined;
  const resolvedHeadingFont =
    vi?.typographyDirection?.headingFont ||
    artistDNA?.typographyPreferences?.headingFont ||
    derivedStyleFonts?.headingFont ||
    baseStyleSignature.displayFont;
  const resolvedBodyFont =
    vi?.typographyDirection?.bodyFont ||
    artistDNA?.typographyPreferences?.bodyFont ||
    derivedStyleFonts?.bodyFont ||
    baseStyleSignature.bodyFont;

  const styleSignature: ArtistStyleSignature = {
    ...baseStyleSignature,
    ...(resolvedDirectionName ? { archetypeName: resolvedDirectionName } : {}),
    ...(resolvedCanvas && vi?.themeMode === "light" ? { bgHex: resolvedCanvas } : {}),
    ...(resolvedHeadingFont ? { displayFont: resolvedHeadingFont } : {}),
    ...(resolvedBodyFont ? { bodyFont: resolvedBodyFont } : {}),
  };

  const visualIdentityPalette = {
    primary: resolvedPrimary || styleSignature.primaryHex,
    secondary: resolvedSecondary || styleSignature.secondaryHex,
    accent: resolvedAccent || styleSignature.accentHex,
    canvas: resolvedCanvas || styleSignature.bgHex,
    ink: resolvedInk || styleSignature.inkPrimary,
  };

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
    primaryColor: visualIdentityPalette.primary,
    secondaryColor: visualIdentityPalette.secondary,
    accentColor: visualIdentityPalette.accent,
    bgHex: styleSignature.bgHex,
    styleSignature,
    avoidTerms: avoidRaw,
    appliedCreativeIdentity: vi,
    visualIdentitySource,
    visualIdentityDirectionId: illustratedDir?.id || selectedDirectionId || undefined,
    visualIdentityDirectionName: resolvedDirectionName,
    visualIdentityPalette,
    visualIdentityTypography: {
      headingFont: resolvedHeadingFont,
      bodyFont: resolvedBodyFont,
      mood: typographyMood || styleSignature.typographyMood,
    },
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
  captionContext?: ArtistCaptionIntelligenceContext;
  recentCaptionsInRun?: string[];
  variationSeed?: number;
}): {
  caption: string;
  hashtags: string[];
  cta: string;
} {
  const { template, release, artistName, genre, smartLinkUrl, directionOverride, captionContext } = input;
  const toHashtagToken = (raw: string, maxLen = 32): string => {
    const words = String(raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9]/g, ""))
      .filter(Boolean);
    let acc = "";
    for (const w of words) {
      if (!acc) {
        acc = w.slice(0, maxLen);
      } else if (acc.length + w.length <= maxLen) {
        acc += w;
      } else {
        break;
      }
    }
    return acc;
  };
  const tagGenre = `#${toHashtagToken(genre, 24) || "Music"}`;
  const tagArtist = `#${toHashtagToken(artistName, 32) || "IndependentArtist"}`;
  const cleanTitle = cleanGraphicText(release.title, 96);
  const tagTitle = `#${toHashtagToken(cleanTitle, 28)}`;
  const stageTags: Record<string, string[]> = {
    foundation: ["#NewEra", "#MusicRelease", "#InTheStudio"],
    pre_release: ["#PreSave", "#ComingSoon", "#NewMusicAlert"],
    release_day: ["#OutNow", "#NowStreaming", "#NewMusicFriday"],
    post_release: ["#NowPlaying", "#MusicCommunity", "#LiveSession"],
  };
  const baseStageTags = stageTags[template.stage] || [];
  const seed = Math.abs(input.variationSeed ?? 0);
  const rotatedStageTag = baseStageTags[seed % Math.max(1, baseStageTags.length)] || "#IndependentMusic";
  const cityTag = captionContext?.location
    ? `#${captionContext.location.split(",")[0].replace(/[^a-zA-Z0-9]/g, "")}`
    : "";
  const hashtags = Array.from(
    new Set([
      tagArtist,
      tagTitle.length > 2 ? tagTitle : "",
      tagGenre,
      ...(cityTag.length > 2 ? [cityTag] : []),
      ...template.copyStructure.hashtagFocus.slice(seed % 2, (seed % 2) + 2),
      rotatedStageTag,
    ].filter((h) => h && h.length > 1))
  ).slice(0, 6);

  const stripTrailingPunct = (s: string) => s.replace(/[.!?…\s]+$/g, "").trim();
  const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);
  const ensureSentence = (s: string) => {
    const t = s.trim();
    if (!t) return "";
    return /[.!?…]$/.test(t) ? t : `${t}.`;
  };
  const trimToWordBoundary = (s: string, maxLen: number): string => {
    const t = s.replace(/\s+/g, " ").trim();
    if (t.length <= maxLen) return t;
    const slice = t.slice(0, Math.max(24, maxLen - 1));
    const lastSpace = slice.lastIndexOf(" ");
    const safeCut = lastSpace > Math.floor(maxLen * 0.55) ? slice.slice(0, lastSpace) : slice;
    return `${safeCut.replace(/[,;:\s—–-]+$/g, "").trim()}…`;
  };

  const trimStorySentence = (raw: string, maxLen: number): string => {
    const cleaned = String(raw || "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
    if (cleaned.length <= maxLen) return stripTrailingPunct(cleaned);
    const slice = cleaned.slice(0, maxLen);
    const lastSentEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
    if (lastSentEnd >= Math.floor(maxLen * 0.42)) {
      return stripTrailingPunct(slice.slice(0, lastSentEnd + 1));
    }
    return stripTrailingPunct(cleanGraphicText(cleaned, maxLen));
  };
  const extraNote = directionOverride ? ` (${directionOverride.trim()})` : "";
  const storySnippet = release.songStory ? trimStorySentence(release.songStory, 190) : "";
  const sonicSnippet = input.sonicDirection
    ? stripTrailingPunct(cleanGraphicText(input.sonicDirection, 140))
    : captionContext?.soundDescription
    ? stripTrailingPunct(cleanGraphicText(captionContext.soundDescription, 140))
    : "";
  const lyricSnippet = input.lyricExcerpt ? stripTrailingPunct(cleanGraphicText(input.lyricExcerpt, 140)) : "";
  const bioSnippet = captionContext?.bioExcerpt ? stripTrailingPunct(cleanGraphicText(captionContext.bioExcerpt, 130)) : "";
  const locationLabel = captionContext?.location ? cleanGraphicText(captionContext.location, 50) : "";
  const identityVisualNote = captionContext?.approvedIdentityDirection
    ? stripTrailingPunct(cleanGraphicText(captionContext.approvedIdentityDirection, 60))
    : "";
  const releaseType = release.releaseType || "Single";
  const releaseTypeLower = releaseType.toLowerCase();
  const hideDate = isAfterReleaseDayDeliverable(template);
  const isOnOrAfterRelease = hideDate || template.stage === "release_day";
  const safeDateNote = !hideDate && release.releaseDate ? release.releaseDate : "";
  const daysUntilDrop = Math.max(0, Math.abs(Math.round(template.dayOffset ?? 2)));
  const countdownPhrase =
    daysUntilDrop === 0
      ? "Drop day is here"
      : daysUntilDrop === 1
      ? "24 hours out"
      : `${daysUntilDrop} days out`;
  const slideMatch = /\b(?:slide|chapter)\s*(\d)/i.exec(`${input.subline} ${input.headline}`);
  const carouselSlideNum = slideMatch ? Number(slideMatch[1]) : 0;

  let leadPrimary = "";
  let ctaAlt1 = template.copyStructure.ctaLabel;
  let ctaAlt2 = template.copyStructure.ctaLabel;

  switch (template.key) {
    case "cover_art_direction":
      leadPrimary = `First look at the cover art for "${cleanTitle}" by ${artistName}${locationLabel ? ` (${locationLabel})` : ""}. ${ensureSentence(
        storySnippet || sonicSnippet || bioSnippet || `Built to set the tone for this ${genre} ${releaseTypeLower}`
      )}`;
      ctaAlt1 = "Bookmark the cover reveal";
      ctaAlt2 = "Tell us what mood this frame signals";
      break;
    case "press_onesheet_bio":
      leadPrimary = `Press sheet ready for "${cleanTitle}" — the new ${genre} ${releaseTypeLower} from ${artistName}${
        locationLabel ? ` (${locationLabel})` : ""
      }${safeDateNote ? `, releasing ${safeDateNote}` : ""}. ${ensureSentence(storySnippet || bioSnippet)}${
        release.producer ? ` Produced by ${cleanGraphicText(release.producer, 50)}.` : ""
      }`.replace(/\s+/g, " ").trim();
      ctaAlt1 = "Read the release background";
      ctaAlt2 = "Share with music press & curators";
      break;
    case "presave_smartlink_hero":
      leadPrimary = `"${cleanTitle}"${safeDateNote ? ` arrives ${safeDateNote}` : " is up next"}. Pre-save it once and it drops straight into your library the second the clock hits midnight.`;
      ctaAlt1 = "Lock your pre-save link";
      ctaAlt2 = "Queue it early for day one";
      break;
    case "sound_dna_story_carousel":
      if (carouselSlideNum === 2) {
        leadPrimary = `Slide 2 goes inside the texture of "${cleanTitle}": ${ensureSentence(
          sonicSnippet ? lowerFirst(sonicSnippet) : `${genre} arrangements built for close headphones`
        )} ${release.producer ? `Produced by ${cleanGraphicText(release.producer, 45)}.` : "Built piece by piece before the final mix."}`;
      } else if (carouselSlideNum === 3) {
        leadPrimary = `Final slide of the "${cleanTitle}" sound story. If you want early access the moment ${artistName} drops${
          safeDateNote ? ` on ${safeDateNote}` : ""
        }, lock the pre-save now.`;
      } else {
        leadPrimary = `Where "${cleanTitle}" started: ${ensureSentence(
          storySnippet || sonicSnippet || `${genre} instinct shaped by ${artistName}`
        )} Swipe through all three parts.`;
      }
      ctaAlt1 = "Swipe the 3-part sound story";
      ctaAlt2 = "Tell us which chapter hits first";
      break;
    case "release_date_announcement":
      leadPrimary = `${safeDateNote ? `Mark ${safeDateNote}. ` : ""}"${cleanTitle}" (${releaseType}) by ${artistName} is officially on the way${
        storySnippet ? ` — ${ensureSentence(lowerFirst(storySnippet))}` : "."
      }`;
      ctaAlt1 = "Save the drop date";
      ctaAlt2 = "Tag someone who needs this first";
      break;
    case "dsp_curator_pitch_pack":
      leadPrimary = `Curator note for "${cleanTitle}" by ${artistName} (${genre}): ${ensureSentence(
        sonicSnippet || storySnippet || "focused vocal delivery anchored in warm percussion"
      )}`;
      ctaAlt1 = "Preview the curator pitch angle";
      ctaAlt2 = "Explore the sonic breakdown";
      break;
    case "teaser_reel_storyboard_1":
      leadPrimary = lyricSnippet
        ? `"${lyricSnippet}" — "${cleanTitle}"${safeDateNote ? ` lands ${safeDateNote}.` : " is up next."}`
        : `Turn it up for the chorus cue on "${cleanTitle}". Full ${releaseTypeLower} lands ${safeDateNote || "soon"}.`;
      ctaAlt1 = "Turn on sound for the preview";
      ctaAlt2 = "Replay the chorus tease";
      break;
    case "countdown_7day_story":
      leadPrimary = `${countdownPhrase}: "${cleanTitle}" drops ${safeDateNote || "shortly"}. ${ensureSentence(
        storySnippet || `Pre-save now so you hear it first from ${artistName}`
      )}`;
      ctaAlt1 = "Set your countdown alert";
      ctaAlt2 = "Pre-save ahead of midnight";
      break;
    case "pre_save_24h_reminder":
      leadPrimary = `Final 24 hours before "${cleanTitle}" by ${artistName} goes live everywhere. Lock the pre-save now so track one is waiting at midnight.`;
      ctaAlt1 = "Finish your pre-save now";
      ctaAlt2 = "Send to a friend before midnight";
      break;
    case "out_now_hero_poster":
      leadPrimary = `"${cleanTitle}" by ${artistName} is out now. ${ensureSentence(
        storySnippet || sonicSnippet || `A fresh ${genre} ${releaseTypeLower}`
      )} Play it front to back and tell us what stood out first.`;
      ctaAlt1 = "Stream it from the top";
      ctaAlt2 = "Add to your daily rotation";
      break;
    case "streaming_canvas_banners":
      leadPrimary = `Updated profile banners and looping canvas visuals for "${cleanTitle}" are ready for release day. Built around ${
        identityVisualNote ? lowerFirst(identityVisualNote) : `${artistName}'s ${genre} aesthetic`
      }.`;
      ctaAlt1 = "Watch the canvas loop live";
      ctaAlt2 = "Screenshot your favorite frame";
      break;
    case "youtube_visualizer_thumb":
      leadPrimary = `The official visualizer for "${cleanTitle}" by ${artistName} is live on YouTube.${
        release.producer ? ` Prod. ${cleanGraphicText(release.producer, 45)}.` : ""
      } Hit play and drop your favorite timestamp below.`;
      ctaAlt1 = "Watch the full visualizer";
      ctaAlt2 = "Drop your timestamp in comments";
      break;
    case "spotify_canvas_vertical_loop":
      leadPrimary = `Play "${cleanTitle}" on Spotify to catch the looping Canvas visual built from the cover art. Screenshot your favorite frame and tag ${artistName}.`;
      ctaAlt1 = "Catch the looping visual";
      ctaAlt2 = "Share your favorite moment";
      break;
    case "apple_music_motion_artwork":
      leadPrimary = `Animated cover artwork is ready for "${cleanTitle}" on Apple Music — bringing ${artistName}'s ${genre} cover art to life inside the player.`;
      ctaAlt1 = "Open motion cover view";
      ctaAlt2 = "Listen in full detail";
      break;
    case "visualizer_short_loop":
      leadPrimary = `Quick chorus loop from "${cleanTitle}". Run it back and comment the exact second that caught your ear.`;
      ctaAlt1 = "Loop it back loud";
      ctaAlt2 = "Drop your favorite timestamp";
      break;
    case "fan_thank_you_card":
      leadPrimary = `Real gratitude to everyone playing, saving, and sharing "${cleanTitle}" since day one. Your ears keep ${artistName} moving.`;
      ctaAlt1 = "Tell us where you're tuning in from";
      ctaAlt2 = "Drop your favorite lyric line";
      break;
    case "lyric_spotlight_quote":
      leadPrimary = `${lyricSnippet ? `"${lyricSnippet}" — ` : ""}Straight from "${cleanTitle}" by ${artistName}. ${ensureSentence(
        storySnippet || "Written in one honest sitting"
      )}`;
      ctaAlt1 = "Save the lyric card";
      ctaAlt2 = "Quote the bar you felt most";
      break;
    case "performance_session_storyboard":
      leadPrimary = `Stripped back and direct: the live session framing for "${cleanTitle}" puts the vocal and groove right up front.`;
      ctaAlt1 = "Watch the live performance angle";
      ctaAlt2 = "Tell us which take hits deeper";
      break;
    case "storytelling_track_breakdown":
      leadPrimary = `Behind the mix on "${cleanTitle}": ${ensureSentence(
        storySnippet || sonicSnippet || `built from patience and ${genre} detail by ${artistName}`
      )}${release.producer ? ` Produced by ${cleanGraphicText(release.producer, 45)}.` : ""}`;
      ctaAlt1 = "Read the production breakdown";
      ctaAlt2 = "Ask about the studio build";
      break;
    case "listener_milestone_reaction":
      leadPrimary = `Still spinning "${cleanTitle}"? Tag ${artistName} whenever it shows up in your playlist, commute, or late-night queue.`;
      ctaAlt1 = "Share how the track fits your week";
      ctaAlt2 = "Tag a friend who plays it loud";
      break;
    case "month_one_recap_bridge":
      leadPrimary = `Three weeks out with "${cleanTitle}". Thanks for spending time with this ${releaseTypeLower} — follow ${artistName} so you're here for what comes next.`;
      ctaAlt1 = "Revisit chapter one";
      ctaAlt2 = "Follow for what comes next";
      break;
    default: {
      const purposeClean = stripTrailingPunct(cleanGraphicText(template.purpose || "", 120));
      const preRelease = !hideDate;
      const dateNote = preRelease && safeDateNote ? ` Arrives ${safeDateNote}.` : "";
      leadPrimary = preRelease
        ? `Early look at "${cleanTitle}" (${releaseTypeLower}) by ${artistName}: ${ensureSentence(
            storySnippet || sonicSnippet || purposeClean || `${genre} release on the way`
          )}${dateNote}`
        : `"${cleanTitle}" by ${artistName} — ${
            lyricSnippet ? `"${lyricSnippet}" · ` : ""
          }${ensureSentence(storySnippet || sonicSnippet || purposeClean || `still streaming across platforms`)}`;
    }
  }

  // Synthesize 3 genuinely distinct syntactic candidates so consecutive deliverables diverge cleanly
  const cand2 = (() => {
    const contextFact = sonicSnippet
      ? lowerFirst(sonicSnippet)
      : storySnippet
      ? lowerFirst(storySnippet)
      : bioSnippet
      ? lowerFirst(bioSnippet)
      : `${genre} songwriting from ${artistName}`;
    if (isOnOrAfterRelease) {
      return `From ${artistName}${locationLabel ? ` in ${locationLabel}` : ""}: "${cleanTitle}" leans into ${ensureSentence(
        contextFact
      )} ${lyricSnippet ? `"${lyricSnippet}" — ` : ""}Which detail stands out most on replay?`;
    }
    return `${artistName}${locationLabel ? ` · ${locationLabel}` : ""} presents "${cleanTitle}" (${releaseType}${
      safeDateNote ? ` · ${safeDateNote}` : ""
    }): ${ensureSentence(contextFact)}`;
  })();

  const cand3 = (() => {
    const detail = lyricSnippet
      ? `"${lyricSnippet}"`
      : storySnippet
      ? ensureSentence(storySnippet)
      : sonicSnippet
      ? ensureSentence(sonicSnippet)
      : ensureSentence(cleanGraphicText(template.purpose || "", 95));
    if (isOnOrAfterRelease) {
      return `If "${cleanTitle}" is in your rotation right now: ${detail} Where does this track fit best in your day?`;
    }
    return `${safeDateNote ? `Set for ${safeDateNote} — ` : `Inside "${cleanTitle}" — `}${
      detail || `${artistName} brings a focused ${genre} release.`
    }`;
  })();

  // Force primary slide-specific caption on carousel slides so slides 1, 2, 3 never duplicate each other
  const isCarouselSlide = template.key === "sound_dna_story_carousel" && carouselSlideNum >= 1;
  const candidates: CaptionCandidateOption[] = isCarouselSlide
    ? [
        {
          structureId: `${template.key}_slide_${carouselSlideNum}`,
          styleTags: ["story", "identity"],
          caption: leadPrimary,
          cta: template.copyStructure.ctaLabel,
        },
      ]
    : [
        {
          structureId: `${template.key}_primary`,
          styleTags: ["story", "identity"],
          caption: leadPrimary,
          cta: template.copyStructure.ctaLabel,
        },
        {
          structureId: `${template.key}_craft_note`,
          styleTags: ["concise", "direct"],
          caption: cand2,
          cta: ctaAlt1,
        },
        {
          structureId: `${template.key}_dialogue`,
          styleTags: ["question", "craft"],
          caption: cand3,
          cta: ctaAlt2,
        },
      ];

  const previousCaptions = [
    ...(captionContext?.recentCaptions || []),
    ...(input.recentCaptionsInRun || []),
  ];

  const identitySeedHash = Array.from(`${artistName}|${genre}|${locationLabel}|${template.key}`).reduce(
    (acc, ch) => (acc * 31 + ch.charCodeAt(0)) & 0x7fffffff,
    0
  );

  // Respect template maxCaptionChars for standard releases; grant proportional headroom only for unusually long artist/release names
  const extraIdentityChars =
    (cleanTitle.length > 28 ? Math.min(180, (cleanTitle.length - 28) * 3) : 0) +
    (artistName.length > 24 ? Math.min(120, (artistName.length - 24) * 2) : 0);
  const effectiveMaxCaptionChars = template.copyStructure.maxCaptionChars + extraIdentityChars;

  const { selected } = selectBestNonRepetitiveCaption({
    candidates,
    previousCaptions,
    avoidTerms: captionContext?.avoidRules || [],
    feedbackDirectives: captionContext?.feedbackDirectives,
    preferredStartIndex: isCarouselSlide ? 0 : seed + identitySeedHash,
    maxChars: Math.max(180, effectiveMaxCaptionChars - 58),
  });

  const hasVerifiedLink = Boolean(
    smartLinkUrl &&
      /^https?:\/\//i.test(smartLinkUrl.trim()) &&
      !/placeholder|example\.com/i.test(smartLinkUrl)
  );
  const chosenCta = selected.cta || template.copyStructure.ctaLabel;
  const footer = hasVerifiedLink
    ? `${chosenCta}: ${smartLinkUrl.trim()}${extraNote}`.replace(/\s+/g, " ").trim()
    : `${chosenCta}${extraNote}`.replace(/\s+/g, " ").trim();
  const maxBodyLen = Math.max(100, effectiveMaxCaptionChars - footer.length - 1);
  let cleanBody = scrubCaptionAvoidTerms(selected.caption, captionContext?.avoidRules || [])
    .replace(/\.\.+/g, ".")
    .replace(/\s+/g, " ")
    .trim();
  cleanBody = trimToWordBoundary(cleanBody, maxBodyLen);

  const caption = `${cleanBody} ${footer}`.replace(/\s+/g, " ").trim();
  if (input.recentCaptionsInRun) {
    input.recentCaptionsInRun.push(caption);
  }
  return {
    caption,
    hashtags,
    cta: chosenCta,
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

  const relTitleLen = String(input.release.title || "").trim().length;
  const relArtistLen = String(input.release.artistName || "").trim().length;
  const longNameAllowance =
    (relTitleLen > 28 ? Math.min(180, (relTitleLen - 28) * 3) : 0) +
    (relArtistLen > 24 ? Math.min(120, (relArtistLen - 24) * 2) : 0);
  const copyMaxAllowed = input.template.copyStructure.maxCaptionChars + 40 + longNameAllowance;
  const copyOk =
    input.caption.trim().length >= 24 &&
    input.caption.trim().length <= copyMaxAllowed &&
    input.cta.trim().length >= 6;
  checks.push({
    id: "qc_copy_length",
    label: "Copy, CTA & Caption Bounds",
    passed: copyOk,
    detail: `${input.caption.length}/${copyMaxAllowed} chars with clear CTA`,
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
  audioAssetId?: string;
} {
  const splits = (release.splits || {}) as Record<string, any>;
  const clearance = String(splits.sampleClearance || "").trim().toLowerCase();
  const rightsCleared =
    clearance !== "uncleared" &&
    clearance !== "disputed" &&
    clearance !== "pending_clearance" &&
    clearance !== "needs_clearance" &&
    splits.masterAudioConfirmed !== false;

  const trackAssetId = Array.isArray((release as any).tracks)
    ? (release as any).tracks.find((t: any) => typeof t?.assetId === "string" && t.assetId.trim())?.assetId
    : undefined;

  const candidateAssetId =
    splits.masterAudioAssetId ||
    release.masterAudioAssetId ||
    release.audioAssetId ||
    trackAssetId;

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

  return {
    rightsCleared,
    audioPath,
    audioAssetId: typeof candidateAssetId === "string" ? candidateAssetId : undefined,
  };
}

function resolveDefaultMotionConfig(
  deliverableOrPromoKey: string,
  durationHint?: number
): {
  audioSection: AudioSectionPreset;
  motionPreset: MotionPreset;
  imageCropMode: ImageCropMode;
  durationSeconds: number;
  showWaveform: boolean;
  requiresAudioForAutoAssemble: boolean;
} {
  switch (deliverableOrPromoKey) {
    case "teaser_reel_storyboard_1":
      return {
        audioSection: "chorus",
        motionPreset: "beat_pulse_cut",
        imageCropMode: "detail_upper",
        durationSeconds: Math.min(8, Math.max(6, durationHint || 8)),
        showWaveform: true,
        requiresAudioForAutoAssemble: true,
      };
    case "spotify_canvas_vertical_loop":
    case "vb_spotify_canvas_hud":
      return {
        audioSection: "chorus",
        motionPreset: "slow_push",
        imageCropMode: "full_frame",
        durationSeconds: 8,
        showWaveform: false, // Spotify Canvas must stay uncluttered
        requiresAudioForAutoAssemble: false, // Spotify Canvas plays silent on DSP loop
      };
    case "apple_music_motion_artwork":
    case "vb_apple_spatial_vector":
      return {
        audioSection: "intro",
        motionPreset: "slow_push",
        imageCropMode: "split_diptych",
        durationSeconds: 8,
        showWaveform: false, // Apple Motion album covers disallow overlaid waveform text
        requiresAudioForAutoAssemble: false,
      };
    case "visualizer_short_loop":
    case "vb_visualizer_oscilloscope":
      return {
        audioSection: "drop",
        motionPreset: "detail_macro_pan",
        imageCropMode: "detail_center",
        durationSeconds: 8,
        showWaveform: true,
        requiresAudioForAutoAssemble: false,
      };
    case "vb_tiktok_kinetic_loop":
      return {
        audioSection: "chorus",
        motionPreset: "beat_pulse_cut",
        imageCropMode: "detail_upper",
        durationSeconds: 8,
        showWaveform: true,
        requiresAudioForAutoAssemble: false,
      };
    case "performance_session_storyboard":
      return {
        audioSection: "verse",
        motionPreset: "slow_push",
        imageCropMode: "detail_upper",
        durationSeconds: 8,
        showWaveform: true,
        requiresAudioForAutoAssemble: true,
      };
    case "streaming_canvas_banners":
      return {
        audioSection: "chorus",
        motionPreset: "widescreen_glide",
        imageCropMode: "full_frame",
        durationSeconds: 8,
        showWaveform: false,
        requiresAudioForAutoAssemble: false,
      };
    case "youtube_visualizer_thumb":
    case "vb_youtube_waveform_banner":
      return {
        audioSection: "chorus",
        motionPreset: deliverableOrPromoKey === "vb_youtube_waveform_banner" ? "widescreen_glide" : "beat_pulse_cut",
        imageCropMode: "full_frame",
        durationSeconds: 8,
        showWaveform: true,
        requiresAudioForAutoAssemble: false,
      };
    case "out_now_hero_poster":
    case "promo_05_out_now":
    case "promo_08_listening_party":
      return {
        audioSection: "chorus",
        motionPreset: "vinyl_spin_split",
        imageCropMode: "full_frame",
        durationSeconds: 8,
        showWaveform: true,
        requiresAudioForAutoAssemble: true,
      };
    case "promo_07_mixtape_download":
    case "promo_09_social_media":
      return {
        audioSection: "drop",
        motionPreset: "beat_pulse_cut",
        imageCropMode: "detail_center",
        durationSeconds: 8,
        showWaveform: true,
        requiresAudioForAutoAssemble: true,
      };
    default:
      return {
        audioSection: "chorus",
        motionPreset: "slow_push",
        imageCropMode: "split_diptych",
        durationSeconds: Math.max(6, Math.min(10, durationHint || 8)),
        showWaveform: true,
        requiresAudioForAutoAssemble: true,
      };
  }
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
  captionContext?: ArtistCaptionIntelligenceContext;
}): Promise<ReleasePromoPackRecord> {
  const captionContext =
    params.captionContext || extractArtistCaptionIntelligenceContext(db, params.release.workspaceId);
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

  const promoEligibility = resolveStoryboardVideoEligibility(params.release);
  const ffmpegAvailable = isFfmpegAvailable();
  const promoMotionKeys = new Set<PromoPackPostKey>([
    "promo_05_out_now",
    "promo_07_mixtape_download",
    "promo_08_listening_party",
  ]);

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
        tpl,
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
        } as PromoPackPostRecord,
      };
    }
  );

  // Auto-render split-audio kinetic MP4 reels for flagship promo music posters via the Brain
  if (params.verifiedCoverPath && promoEligibility.rightsCleared && promoEligibility.audioPath && ffmpegAvailable) {
    const motionTargets = promoResults.filter((r) => promoMotionKeys.has(r.tpl.key));
    await mapWithConcurrency(motionTargets, 3, async (r) => {
      const motionCfg = resolveDefaultMotionConfig(r.tpl.key, 8);
      const posterDiskPath = r.post.visualPreviewUrl.startsWith("/uploads/covers/")
        ? resolveStoredCoverPath(r.post.visualPreviewUrl.slice("/uploads/covers/".length))
        : null;
      const vidRes = await renderVideoDeliverableMp4Async({
        workspaceId: params.release.workspaceId,
        releaseId: params.release.id,
        deliverableKey: r.tpl.key,
        coverPath: params.verifiedCoverPath!,
        posterPath: posterDiskPath,
        audioPath: promoEligibility.audioPath,
        durationSeconds: motionCfg.durationSeconds,
        audioSection: motionCfg.audioSection,
        motionPreset: motionCfg.motionPreset,
        imageCropMode: motionCfg.imageCropMode,
        width: 1080,
        height: 1080,
        accentColor: params.accentColor,
        showWaveform: motionCfg.showWaveform,
      });
      if (vidRes.success && vidRes.publicUrl) {
        r.post.videoStatus = "rendered_mp4";
        r.post.videoHasAudio = Boolean(vidRes.hasAudio);
        r.post.videoPreviewUrl = vidRes.publicUrl;
        r.post.videoWidth = vidRes.width;
        r.post.videoHeight = vidRes.height;
        r.post.videoDurationSeconds = vidRes.durationSeconds;
        r.post.videoSizeBytes = vidRes.sizeBytes;
        r.post.audioSection = vidRes.audioSection;
        r.post.audioStartSeconds = vidRes.audioStartSeconds;
        r.post.motionPreset = vidRes.motionPreset;
        r.post.imageCropMode = vidRes.imageCropMode;
      }
    });
  }

  const posts: PromoPackPostRecord[] = [];
  const previousCaptionsInPack: string[] = [];
  for (const r of promoResults) {
    for (const fKey of r.localMissing) missingFieldSet.add(fKey);
    renderedPostTiles.push(r.tile);
    const intelligentCopy = buildIntelligentPromoPostCopy({
      postKey: r.post.key,
      postTitle: r.post.title,
      creativePurpose: r.post.creativePurpose,
      index: r.post.index,
      artistContext: captionContext,
      releaseTitle: params.release.title,
      releaseType: params.release.releaseType || "Single",
      releaseDate: params.release.releaseDate,
      songStory: params.release.songStory,
      smartLinkUrl: smartLink,
      details: params.details as Record<string, string | undefined>,
      previousCaptionsInPack,
    });
    r.post.caption = intelligentCopy.caption;
    r.post.cta = intelligentCopy.cta;
    r.post.hashtags = intelligentCopy.hashtags;
    r.post.platformCaptions = intelligentCopy.platformCaptions;
    previousCaptionsInPack.push(intelligentCopy.caption);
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
  templates?: CampaignDeliverableTemplate[];
  captionContext?: ArtistCaptionIntelligenceContext;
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
    const activeTemplates = params.templates && params.templates.length > 0 ? params.templates : CAMPAIGN_TEMPLATES;
    const templateKeys = activeTemplates.map((t) => `${t.key}: ${t.purpose}`).join("\n");
    const ctx = params.captionContext;
    const promptLines = [
      `You are KeedoHub's Production Brain. Draft genuinely distinct 1-sentence campaign hooks (JSON object keyed by template key) for artist "${params.artistName}", release "${params.release.title}" (${params.release.releaseType}, genre: ${params.release.genre}, drop date: ${params.release.releaseDate}).`,
      `Sonic direction: ${params.sonicDirection}. Visual mood: ${params.visualMood}.`,
      ctx?.voiceTraits?.length ? `Voice traits: ${ctx.voiceTraits.join(", ")}.` : "",
      ctx?.approvedIdentityDirection ? `Approved Creative Identity: ${ctx.approvedIdentityDirection}.` : "",
      ctx?.avoidRules?.length ? `STRICT AVOID TERMS/TOPICS: ${ctx.avoidRules.join(", ")}.` : "",
      ctx?.feedbackDirectives?.revisionLessons?.length
        ? `Respect recent artist revision feedback: ${ctx.feedbackDirectives.revisionLessons.slice(0, 3).join(" | ")}.`
        : "",
      ctx?.feedbackDirectives?.approvedNotes?.length
        ? `Match approved tone notes: ${ctx.feedbackDirectives.approvedNotes.slice(0, 3).join(" | ")}.`
        : "",
      ctx?.recentCaptions?.length
        ? `Do NOT repeat these recent opening lines/structures: ${ctx.recentCaptions.slice(0, 6).map((c) => `"${c.slice(0, 75)}"`).join("; ")}.`
        : "",
      `Vary your sentence openers across keys (never repeat the same opening 3 words). Never invent stream counts, awards, playlist placements, or unprovided lyrics. Keep each hook under 120 chars.`,
      `Keys:\n${templateKeys}`,
    ].filter(Boolean);
    const response = await generateGeminiContent({
      taskId: "release_campaign_hooks",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: promptLines.join("\n"),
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
        modelUsed: response._aiMeta?.model || getGeminiTextModel(),
        headlineHooks: parsed as Record<string, string>,
      };
    }
  } catch (err: any) {
    return {
      aiUsed: false,
      fallbackUsed: true,
      modelUsed: getGeminiTextModel(),
      note: "AI headline generation unavailable; using deterministic campaign hooks.",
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
  overrideFamily?: DesignMasterFamilyId;
  overrideTemplateId?: string;
  campaignObjective?: CampaignObjective;
  templateSuiteId?: CampaignTemplateSuiteId;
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
  const activeSuiteId: CampaignTemplateSuiteId = params.templateSuiteId
    ? normalizeCampaignTemplateSuiteId(params.templateSuiteId)
    : normalizeCampaignTemplateSuiteId(existingPkg?.templateSuiteId);
  const activeSuiteMeta = getCampaignTemplateSuiteMeta(activeSuiteId);
  const activeTemplates = getCampaignTemplatesForSuite(activeSuiteId);
  const isSuiteSwitch = Boolean(
    existingPkg &&
      normalizeCampaignTemplateSuiteId(existingPkg.templateSuiteId) !== activeSuiteId
  );
  const isVersionUpgrade = Boolean(
    existingPkg &&
      !isSuiteSwitch &&
      (existingPkg.templateLibraryVersion !== activeSuiteMeta.version ||
        existingPkg.renderRevision !== CAMPAIGN_RENDER_REVISION)
  );
  if (
    existingPkg &&
    !params.forceRegenerate &&
    !params.simulateAiFailure &&
    !isSuiteSwitch &&
    !isVersionUpgrade &&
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
      params.remixSeed,
      existingPkg?.creativeIdentityVersionId || existingPkg?.contextBrief?.creativeIdentityVersionId || null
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

    const captionContext = extractArtistCaptionIntelligenceContext(db, release.workspaceId);
    const recentCaptionsInRun: string[] = [];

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
              templates: activeTemplates,
              captionContext,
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
                3500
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
          summary: `Planned ${activeTemplates.length} deliverables (${activeSuiteMeta.name}) across Foundation, Pre-release, Release Day, and Post-release.`,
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
    const hasRealLyrics = Boolean(
      release.lyrics?.fullText ||
        release.lyrics?.plainText ||
        (Array.isArray(release.lyrics?.lines) && release.lyrics.lines.length > 0)
    );
    const verifiedLyricsText = hasRealLyrics ? lyricExcerpt : "";
    const initialPromoDetails = extractPromoDetailsFromContext(
      release.workspaceId,
      release,
      artistDNA,
      existingPkg?.promoPack?.promoDetails
    );

    const ffmpegReady = isFfmpegAvailable();

    // Phase 2: Deterministic campaign-level design family selection & repetition prevention
    const campaignSelection = selectCampaignDesignDirection({
      workspaceId: release.workspaceId,
      releaseId: release.id,
      productionType: "release_campaign",
      objective:
        params.campaignObjective ||
        (String(release.releaseType || "").toLowerCase().includes("album") ||
        String(release.releaseType || "").toLowerCase().includes("ep")
          ? "album_rollout"
          : "launch_single"),
      genre,
      hasReleaseArtwork: Boolean(verifiedCoverPath),
      hasArtistPhoto: Boolean(verifiedArtistPhotoPath),
      deliverableKeys: activeTemplates.map((t) => ({ key: t.key, stage: t.stage })),
      overrideFamily: params.overrideFamily,
      overrideTemplateId: params.overrideTemplateId,
      seed: params.remixSeed || 0,
    });
    const assignmentByKey = new Map(
      campaignSelection.deliverableAssignments.map((a) => [a.key, a])
    );

    // Run campaign deliverables and promo pack sequentially (4 workers each) to prevent
    // ImageMagick + FFmpeg CPU oversubscription across 15+ simultaneous subprocesses.
    const renderedGroups = await mapWithConcurrency(activeTemplates, 4, async (tpl): Promise<CampaignDeliverableRecord[]> => {
        const assignedMaster = assignmentByKey.get(tpl.key);
        const scheduledDate = addDaysToIsoDate(release.releaseDate, tpl.dayOffset) || release.releaseDate;
        const offsetLabel = resolveOffsetLabel(tpl.dayOffset);
        const stageSmartLinkUrl = resolveSmartLink(release, tpl.stage);
        const tplHideDate = isAfterReleaseDayDeliverable(tpl);
        const tplReleaseDate = tplHideDate ? "" : release.releaseDate;
        const tplTokens = tplHideDate ? { ...tokens, releaseDate: "" } : tokens;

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
                releaseDate: tplReleaseDate,
                genre,
                offsetLabel: `${offsetLabel} · Slide ${sd.slideNum}/3`,
                primaryColor: dnaReadiness.primaryColor,
                secondaryColor: dnaReadiness.secondaryColor,
                accentColor: dnaReadiness.accentColor,
                versionNumber: sd.slideNum,
                coverPath: verifiedCoverPath,
                artistPhotoPath: verifiedArtistPhotoPath,
                songStory: release.songStory,
                lyrics: verifiedLyricsText,
                smartLink: stageSmartLinkUrl,
                producer: release.producer,
                releaseType: release.releaseType,
                ctaText: tpl.copyStructure.ctaLabel,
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
                captionContext,
                recentCaptionsInRun,
                variationSeed: (params.remixSeed || 0) + sd.slideNum,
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
                designMasterId: assignedMaster?.templateId || campaignSelection.leadMasterId,
                designMasterVersion: assignedMaster?.templateVersion || campaignSelection.leadMasterVersion,
                designFamily: assignedMaster?.family || campaignSelection.selectedFamily,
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
          interpolateTemplateText(tpl.copyStructure.headlineTemplate, tplTokens),
          160
        );
        const subline = cleanGraphicText(
          interpolateTemplateText(tpl.copyStructure.sublineTemplate, tplTokens),
          180
        );

        const rendered = await renderCampaignGraphicToPngAsync({
          workspaceId: release.workspaceId,
          releaseId: release.id,
          template: tpl,
          headline,
          subline,
          artistName,
          releaseTitle: release.title,
          releaseDate: tplReleaseDate,
          genre,
          offsetLabel,
          primaryColor: dnaReadiness.primaryColor,
          secondaryColor: dnaReadiness.secondaryColor,
          accentColor: dnaReadiness.accentColor,
          versionNumber: 1,
          coverPath: verifiedCoverPath,
          artistPhotoPath: verifiedArtistPhotoPath,
          songStory: release.songStory,
          lyrics: verifiedLyricsText,
          smartLink: stageSmartLinkUrl,
          producer: release.producer,
          releaseType: release.releaseType,
          ctaText: tpl.copyStructure.ctaLabel,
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
          captionContext,
          recentCaptionsInRun,
          variationSeed: (params.remixSeed || 0) + activeTemplates.findIndex((x) => x.key === tpl.key),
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
                textOverlay: interpolateTemplateText(shot.textOverlay, tplTokens),
              })),
            }
          : undefined;

        const formats: Array<"png" | "txt" | "json" | "mp4"> = [...tpl.exportSpecs.formats];
        let videoStatus: CampaignDeliverableRecord["videoStatus"];
        let videoHasAudio: boolean | undefined;
        let videoPreviewUrl: string | undefined;
        let videoWidth: number | undefined;
        let videoHeight: number | undefined;
        let videoDurationSeconds: number | undefined;
        let videoSizeBytes: number | undefined;
        let audioSection: AudioSectionPreset | undefined;
        let audioStartSeconds: number | undefined;
        let motionPreset: MotionPreset | undefined;
        let imageCropMode: ImageCropMode | undefined;

        if (
          tpl.deliverableKind === "storyboard" ||
          tpl.key === "out_now_hero_poster" ||
          tpl.key === "youtube_visualizer_thumb"
        ) {
          const videoEligibility = resolveStoryboardVideoEligibility(release);
          const motionCfg = resolveDefaultMotionConfig(tpl.key, tpl.storyboardTemplate?.durationSeconds);
          const hasRequiredAudio = motionCfg.requiresAudioForAutoAssemble
            ? Boolean(videoEligibility.audioPath)
            : true;
          if (verifiedCoverPath && videoEligibility.rightsCleared && hasRequiredAudio && ffmpegReady) {
            const posterDiskPath = rendered.url.startsWith("/uploads/covers/")
              ? resolveStoredCoverPath(rendered.url.slice("/uploads/covers/".length))
              : null;
            const audioForRender =
              tpl.key === "spotify_canvas_vertical_loop" ||
              tpl.key === "apple_music_motion_artwork" ||
              tpl.key === "vb_spotify_canvas_hud" ||
              tpl.key === "vb_apple_spatial_vector"
                ? null
                : videoEligibility.audioPath;
            const vidRes = await renderVideoDeliverableMp4Async({
              workspaceId: release.workspaceId,
              releaseId: release.id,
              deliverableKey: tpl.key,
              coverPath: verifiedCoverPath,
              posterPath: posterDiskPath,
              audioPath: audioForRender,
              durationSeconds: motionCfg.durationSeconds,
              audioSection: motionCfg.audioSection,
              motionPreset: motionCfg.motionPreset,
              imageCropMode: motionCfg.imageCropMode,
              width: tpl.primaryDimensions.width,
              height: tpl.primaryDimensions.height,
              accentColor: dnaReadiness.accentColor,
              showWaveform: motionCfg.showWaveform,
            });
            if (vidRes.success && vidRes.publicUrl) {
              videoStatus = "rendered_mp4";
              videoHasAudio = Boolean(vidRes.hasAudio);
              videoPreviewUrl = vidRes.publicUrl;
              videoWidth = vidRes.width;
              videoHeight = vidRes.height;
              videoDurationSeconds = vidRes.durationSeconds;
              videoSizeBytes = vidRes.sizeBytes;
              audioSection = vidRes.audioSection;
              audioStartSeconds = vidRes.audioStartSeconds;
              motionPreset = vidRes.motionPreset;
              imageCropMode = vidRes.imageCropMode;
              if (!formats.includes("mp4")) formats.push("mp4");
            } else {
              videoStatus = tpl.deliverableKind === "storyboard" ? "storyboard_only" : undefined;
              videoHasAudio = false;
            }
          } else {
            videoStatus = tpl.deliverableKind === "storyboard" ? "storyboard_only" : undefined;
            videoHasAudio = false;
          }
        }

        const provenanceLabel =
          tpl.deliveryNature === "storyboard_and_visual_frame"
            ? videoStatus === "rendered_mp4"
              ? "Rendered MP4 Motion Reel + Storyboard Pack"
              : "Storyboard & Visual Frame Pack (FFmpeg Motion Pathway Enabled)"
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
            designMasterId: assignedMaster?.templateId || campaignSelection.leadMasterId,
            designMasterVersion: assignedMaster?.templateVersion || campaignSelection.leadMasterVersion,
            designFamily: assignedMaster?.family || campaignSelection.selectedFamily,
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
            videoWidth,
            videoHeight,
            videoDurationSeconds,
            videoSizeBytes,
            audioSection,
            audioStartSeconds,
            motionPreset,
            imageCropMode,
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
      });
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
      captionContext,
    });
    const aiCopy = await aiCopyPromise;

    const deliverables: CampaignDeliverableRecord[] = renderedGroups.flat();

    // Apply Gemini-enriched headline hooks & provenance once parallel copy completes
    for (let dIdx = 0; dIdx < deliverables.length; dIdx++) {
      const deliv = deliverables[dIdx];
      if (deliv.carouselSlide) continue;
      const aiHookOverride = aiCopy.headlineHooks?.[deliv.key];
      if (aiHookOverride) {
        const tpl = getCampaignTemplateByKey(deliv.key);
        if (tpl) {
          const safeAiHook = scrubCaptionAvoidTerms(String(aiHookOverride).slice(0, 72), captionContext.avoidRules);
          const enriched = buildDeterministicCaptionAndHashtags({
            template: tpl,
            release,
            artistName,
            genre,
            smartLinkUrl: deliv.smartLinkUrl,
            headline: safeAiHook ? `${deliv.headline} (${safeAiHook})` : deliv.headline,
            subline: deliv.subline,
            lyricExcerpt,
            sonicDirection: artistDNA?.soundDescription,
            captionContext,
            recentCaptionsInRun,
            variationSeed: (params.remixSeed || 0) + dIdx,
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
    const runningPlatformCaptions: string[] = [...captionContext.recentCaptions.slice(0, 12)];
    for (let dIdx = 0; dIdx < deliverables.length; dIdx++) {
      const deliv = deliverables[dIdx];
      const slot = scheduleMap.get(deliv.key);
      if (slot) {
        deliv.scheduledDate = slot.scheduledDate;
        deliv.suggestedTimeLocal = slot.suggestedTimeLocal;
        deliv.suggestedWindowLabel = slot.suggestedWindowLabel;
        deliv.timezone = slot.timezone;
      }
      const captionPack = formatPlatformCaptionPack({
        deliverableKey: deliv.key,
        deliverableTitle: deliv.title,
        stage: deliv.stage,
        purpose: deliv.purpose,
        baseCaption: deliv.caption,
        baseHashtags: deliv.hashtags,
        baseCta: deliv.cta,
        releaseTitle: release.title,
        artistName,
        genre,
        releaseDate: isAfterReleaseDayDeliverable(deliv) ? undefined : release.releaseDate,
        songStory: release.songStory,
        artistLocation: (artistDNA as any)?.location || captionContext.location,
        approvedIdentityDirection: captionContext.approvedIdentityDirection,
        visualMood: captionContext.approvedIdentityMood || artistDNA?.visualDirection,
        soundDescription: captionContext.soundDescription,
        voiceTraits: captionContext.voiceTraits,
        avoidRules: captionContext.avoidRules,
        recentCaptions: runningPlatformCaptions,
        variationSeed: (params.remixSeed || 0) + dIdx,
        canonicalLinks: resolveCanonicalReleaseLinks(release, deliv.stage),
      });
      deliv.platformCaptions = captionPack.platformCaptions;
      if (captionPack.platformCaptions.instagram) {
        runningPlatformCaptions.push(captionPack.platformCaptions.instagram);
      }
      if (captionPack.platformCaptions.tiktok) {
        runningPlatformCaptions.push(captionPack.platformCaptions.tiktok);
      }
      if (deliv.hashtags.length === 0) deliv.hashtags = captionPack.hashtags;
    }

    // Preserve artist progress & existing approvals when upgrading visuals on an existing package
    const prevByKey = new Map(
      (existingPkg?.deliverables || []).map((d) => [d.key, d])
    );
    const shouldPreserveState = Boolean(
      existingPkg &&
        !isSuiteSwitch &&
        (isVersionUpgrade || params.autoApprove || existingPkg.status === "delivered")
    );
    if (shouldPreserveState) {
      for (const deliv of deliverables) {
        const prev = prevByKey.get(deliv.key);
        if (!prev) continue;
        deliv.artistStatus = prev.artistStatus || deliv.artistStatus;
        deliv.artistNote = prev.artistNote ?? deliv.artistNote;
        deliv.artistUpdatedAt = prev.artistUpdatedAt ?? deliv.artistUpdatedAt;
        deliv.deliveredAssetId = prev.deliveredAssetId ?? deliv.deliveredAssetId;
        deliv.deliveredContentItemId = prev.deliveredContentItemId ?? deliv.deliveredContentItemId;
        deliv.versionNumber = (prev.versionNumber || 1) + 1;
        if (prev.approvalStatus === "approved" || existingPkg?.status === "delivered") {
          deliv.approvalStatus = prev.approvalStatus;
          deliv.reviewedAt = prev.reviewedAt || now;
          deliv.reviewedByName = prev.reviewedByName || params.actor.name;
          deliv.founderActorId = prev.founderActorId || params.actor.id;
        }
      }
      if (existingPkg?.promoPack?.status === "delivered") {
        promoPack.status = "delivered";
      }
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
      templateSuiteId: activeSuiteId,
      templateSuiteName: activeSuiteMeta.name,
      templateLibraryVersion: activeSuiteMeta.version,
      renderRevision: CAMPAIGN_RENDER_REVISION,
      status: shouldPreserveState && existingPkg?.status === "delivered" ? "delivered" : "pending_founder_review",
      approvedAt: shouldPreserveState ? existingPkg?.approvedAt : undefined,
      approvedByName: shouldPreserveState ? existingPkg?.approvedByName : undefined,
      deliveredAt: shouldPreserveState ? existingPkg?.deliveredAt : undefined,
      deliveredByName: shouldPreserveState ? existingPkg?.deliveredByName : undefined,
      executionRunId: run.id,
      campaignSpanDays: maxOffset - minOffset,
      earliestScheduledDate: sortedDates[0] || release.releaseDate,
      latestScheduledDate: sortedDates[sortedDates.length - 1] || release.releaseDate,
      coverAnchored: Boolean(verifiedCoverPath),
      creativeIdentityVersionId:
        existingPkg?.creativeIdentityVersionId ||
        dnaReadiness.appliedCreativeIdentity?.id ||
        undefined,
      creativeIdentityVersionNumber:
        existingPkg?.creativeIdentityVersionNumber ||
        dnaReadiness.appliedCreativeIdentity?.versionNumber ||
        (dnaReadiness.appliedCreativeIdentity ? 1 : undefined),
      creativeIdentityDirectionName:
        existingPkg?.creativeIdentityDirectionName ||
        dnaReadiness.appliedCreativeIdentity?.directionName ||
        undefined,
      dnaCompletenessScore: dnaReadiness.dnaCompletenessScore,
      missingDnaFields: dnaReadiness.missingDnaFields,
      honestReadinessNotes: dnaReadiness.honestReadinessNotes,
      contextBrief: {
        summary: `${release.title} (${release.releaseType}) by ${artistName} · ${genre} · ${activeSuiteMeta.shortName} (${deliverables.length} deliverables, ${maxOffset - minOffset}-day span) + ${promoPack.posts.length}-post 1080×1080 Artist Promo Pack.`,
        sonicDirection: artistDNA?.soundDescription || `${genre} contemporary sound profile`,
        visualPalette: [
          dnaReadiness.primaryColor,
          dnaReadiness.secondaryColor,
          dnaReadiness.accentColor,
          dnaReadiness.bgHex,
        ],
        compositionDirection: recommendedCompositionName,
        memorySignalsUsed: retrieval.memories.slice(0, 5).map((m) => m.title || m.content.slice(0, 48)),
        creativeIdentityVersionId:
          existingPkg?.creativeIdentityVersionId ||
          dnaReadiness.appliedCreativeIdentity?.id ||
          undefined,
        creativeIdentityVersionNumber:
          existingPkg?.creativeIdentityVersionNumber ||
          dnaReadiness.appliedCreativeIdentity?.versionNumber ||
          (dnaReadiness.appliedCreativeIdentity ? 1 : undefined),
        creativeIdentityDirectionName:
          existingPkg?.creativeIdentityDirectionName ||
          dnaReadiness.appliedCreativeIdentity?.directionName ||
          undefined,
        visualIdentitySource: dnaReadiness.visualIdentitySource,
        visualIdentityDirectionId: dnaReadiness.visualIdentityDirectionId,
        visualIdentityDirectionName: dnaReadiness.visualIdentityDirectionName,
        visualIdentityPalette: dnaReadiness.visualIdentityPalette,
        visualIdentityTypography: dnaReadiness.visualIdentityTypography,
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
      templateIntelligence: {
        decisionId: campaignSelection.decisionId,
        selectedFamily: campaignSelection.selectedFamily,
        selectedFamilyName: campaignSelection.selectedFamilyName,
        leadMasterId: campaignSelection.leadMasterId,
        leadMasterName: campaignSelection.leadMasterName,
        leadMasterVersion: campaignSelection.leadMasterVersion,
        selectionMode: campaignSelection.selectionMode,
        identityStatus: campaignSelection.identityStatus,
        identityNotice: campaignSelection.identityNotice,
        avoidedFamilies: campaignSelection.avoidedFamilies,
        avoidedTemplateIds: campaignSelection.avoidedTemplateIds,
        rationale: campaignSelection.rationale,
        deterministicSignature: campaignSelection.deterministicSignature,
        decidedAt: campaignSelection.decidedAt,
      },
      requestedAt: now,
      requestedByUserId: params.actor.id,
      requestedByName: params.actor.name,
      createdAt: existingPkg?.createdAt || now,
      updatedAt: now,
    });

    recordCampaignSelectionUsage(campaignSelection, params.actor.id);
    db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);

    run = db.updateBrainExecutionRun(run.id, {
      status: "completed",
      currentStage: "review_ready",
      completedAt: new Date().toISOString(),
      outputArtifact: {
        brief: pkg.contextBrief.summary,
        contextDigest: `DNA ${pkg.dnaCompletenessScore}% | ${pkg.deliverables.length} deliverables | ${activeSuiteMeta.name} v${activeSuiteMeta.version}`,
        compositionFamilyId: deliverables[0]?.compositionFamilyId || "minimal_architectural",
        compositionFamilyName: recommendedCompositionName,
        aspectRatio: deliverables[0]?.primaryDimensions?.aspectRatio || "1:1",
        executionMode: aiCopy.aiUsed ? "ai_image_or_copy" : "deterministic_render",
        checklist: [
          `Campaign Package ID: ${pkg.id}`,
          `Template Suite: ${activeSuiteMeta.name} v${activeSuiteMeta.version}`,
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
    const isGateBlock =
      err?.code === "QC_BLOCKED" ||
      err?.code === "FOUNDER_APPROVAL_REQUIRED" ||
      err?.code === "PROMO_PACK_APPROVAL_REQUIRED" ||
      err?.statusCode === 409;
    const outErr: any = new Error(
      isGateBlock
        ? message
        : `Campaign assembly failed safely (${message}); retryable after storage recovery.`
    );
    outErr.statusCode = err?.statusCode || 503;
    if (err?.code) outErr.code = err.code;
    if (err?.blockingKeys) outErr.blockingKeys = err.blockingKeys;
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
    if (target.qcPassed === false) {
      const failedChecks = (target.qcChecks || [])
        .filter((c) => !c.passed)
        .map((c) => c.label)
        .slice(0, 4);
      const err: any = new Error(
        `Cannot approve "${target.title}" while deterministic QC has failed${failedChecks.length ? ` (${failedChecks.join(", ")})` : ""}. Regenerate or resolve QC checks first.`
      );
      err.statusCode = 409;
      err.code = "QC_BLOCKED";
      throw err;
    }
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
    const dnaReadiness = evaluateDnaReadiness(
      release,
      artistDNA,
      verifiedCoverPath,
      undefined,
      pkg.creativeIdentityVersionId || pkg.contextBrief?.creativeIdentityVersionId || null
    );
    const nextVersion = (target.versionNumber || 1) + 1;
    const guidance = (params.directionOverride || params.note || target.adjustmentReason || "").trim();
    const lyricExcerpt = extractRealLyricExcerpt(release);
    const stageSmartLinkUrl = resolveSmartLink(release, tpl.stage);

    const hideDate = isAfterReleaseDayDeliverable(tpl);
    const tokens = {
      releaseTitle: release.title,
      artistName: pkg.artistName,
      releaseType: release.releaseType || "Single",
      releaseDate: hideDate ? "" : release.releaseDate,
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

    const verifiedArtistPhotoPath = resolveVerifiedArtistPhotoPath(
      release.workspaceId,
      artistDNA,
      release
    );
    const hasRealLyrics = Boolean(
      release.lyrics?.fullText ||
        release.lyrics?.plainText ||
        (Array.isArray(release.lyrics?.lines) && release.lyrics.lines.length > 0)
    );
    const rendered = await renderCampaignGraphicToPngAsync({
      workspaceId: release.workspaceId,
      releaseId: release.id,
      template: tpl,
      headline,
      subline,
      artistName: pkg.artistName,
      releaseTitle: release.title,
      releaseDate: hideDate ? "" : release.releaseDate,
      genre: tokens.genre,
      offsetLabel: target.offsetLabel,
      primaryColor: dnaReadiness.primaryColor,
      secondaryColor: dnaReadiness.secondaryColor,
      accentColor: dnaReadiness.accentColor,
      versionNumber: target.carouselSlide?.slideIndex || nextVersion,
      coverPath: verifiedCoverPath,
      artistPhotoPath: verifiedArtistPhotoPath,
      songStory: release.songStory,
      lyrics: hasRealLyrics ? lyricExcerpt : "",
      smartLink: stageSmartLinkUrl,
      producer: release.producer,
      releaseType: release.releaseType,
      ctaText: tpl.copyStructure.ctaLabel,
      styleSignature: dnaReadiness.styleSignature,
    });

    const regenCaptionContext = extractArtistCaptionIntelligenceContext(db, release.workspaceId);
    const siblingCaptions = pkg.deliverables
      .filter((d) => d.key !== target.key && d.caption)
      .map((d) => d.caption);
    if (target.caption) siblingCaptions.push(target.caption);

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
      captionContext: regenCaptionContext,
      recentCaptionsInRun: siblingCaptions,
      variationSeed: nextVersion,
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

    if (
      tpl.deliverableKind === "storyboard" ||
      target.key === "out_now_hero_poster" ||
      target.key === "youtube_visualizer_thumb"
    ) {
      const videoEligibility = resolveStoryboardVideoEligibility(release);
      const motionCfg = resolveDefaultMotionConfig(target.key, tpl.storyboardTemplate?.durationSeconds);
      const hasRequiredAudio = motionCfg.requiresAudioForAutoAssemble
        ? Boolean(videoEligibility.audioPath)
        : true;
      if (verifiedCoverPath && videoEligibility.rightsCleared && hasRequiredAudio && isFfmpegAvailable()) {
        const posterDiskPath = rendered.url.startsWith("/uploads/covers/")
          ? resolveStoredCoverPath(rendered.url.slice("/uploads/covers/".length))
          : null;
        const audioForRender =
          target.key === "spotify_canvas_vertical_loop" ||
          target.key === "apple_music_motion_artwork" ||
          target.key === "vb_spotify_canvas_hud" ||
          target.key === "vb_apple_spatial_vector"
            ? null
            : videoEligibility.audioPath;
        const vidRes = await renderVideoDeliverableMp4Async({
          workspaceId: release.workspaceId,
          releaseId: release.id,
          deliverableKey: target.key,
          coverPath: verifiedCoverPath,
          posterPath: posterDiskPath,
          audioPath: audioForRender,
          durationSeconds: motionCfg.durationSeconds,
          audioSection: motionCfg.audioSection,
          motionPreset: motionCfg.motionPreset,
          imageCropMode: motionCfg.imageCropMode,
          width: tpl.primaryDimensions.width,
          height: tpl.primaryDimensions.height,
          accentColor: dnaReadiness.accentColor,
          showWaveform: motionCfg.showWaveform,
        });
        if (vidRes.success && vidRes.publicUrl) {
          target.videoStatus = "rendered_mp4";
          target.videoHasAudio = Boolean(vidRes.hasAudio);
          target.videoPreviewUrl = vidRes.publicUrl;
          target.videoWidth = vidRes.width;
          target.videoHeight = vidRes.height;
          target.videoDurationSeconds = vidRes.durationSeconds;
          target.videoSizeBytes = vidRes.sizeBytes;
          target.audioSection = vidRes.audioSection;
          target.audioStartSeconds = vidRes.audioStartSeconds;
          target.motionPreset = vidRes.motionPreset;
          target.imageCropMode = vidRes.imageCropMode;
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
      deliverableKey: target.key,
      deliverableTitle: target.title,
      stage: target.stage,
      purpose: target.purpose,
      baseCaption: copyResult.caption,
      baseHashtags: copyResult.hashtags,
      baseCta: copyResult.cta,
      releaseTitle: release.title,
      artistName: pkg.artistName,
      genre: tokens.genre,
      releaseDate: hideDate ? undefined : release.releaseDate,
      songStory: release.songStory,
      artistLocation: (artistDNA as any)?.location || regenCaptionContext.location,
      approvedIdentityDirection: regenCaptionContext.approvedIdentityDirection,
      visualMood: regenCaptionContext.approvedIdentityMood,
      soundDescription: regenCaptionContext.soundDescription,
      voiceTraits: regenCaptionContext.voiceTraits,
      avoidRules: regenCaptionContext.avoidRules,
      recentCaptions: siblingCaptions,
      variationSeed: nextVersion,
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
  qcBlockedKeys: string[];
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
  const qcBlockedKeys: string[] = [];

  pkg.deliverables = pkg.deliverables.map((d) => {
    if (d.approvalStatus === "approved") return d;
    if (d.qcPassed === false) {
      qcBlockedKeys.push(d.key);
      return d;
    }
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
    qcBlockedKeys,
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
  const qcFailed = pkg.deliverables.filter((d) => d.qcPassed === false);
  if (qcFailed.length > 0) {
    const detailedList = qcFailed
      .map((d) => {
        const failedLabels = (d.qcChecks || [])
          .filter((c) => !c.passed)
          .map((c) => c.label)
          .join(" / ");
        return failedLabels ? `${d.title} [${failedLabels}]` : d.title;
      })
      .join(", ");
    const err: any = new Error(
      `Deterministic QC must pass before delivery: ${qcFailed.length} deliverable(s) currently fail QC (${detailedList}).`
    );
    err.statusCode = 409;
    err.code = "QC_BLOCKED";
    err.blockingKeys = qcFailed.map((d) => d.key);
    throw err;
  }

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
          designMasterId: deliv.designMasterId,
          designMasterVersion: deliv.designMasterVersion,
          designFamily: deliv.designFamily,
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
    if (d.videoPreviewUrl) {
      promoteCampaignMediaRetention(d.videoPreviewUrl, "delivered");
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
      if (p.videoPreviewUrl) {
        promoteCampaignMediaRetention(p.videoPreviewUrl, "delivered");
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
    `${pkg.deliverables.length} founder-approved promotional assets, copy packs, and schedule posts (${pkg.earliestScheduledDate} to ${pkg.latestScheduledDate}) are ready in your Release Campaign Kit.`,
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
    designMasterId: d.designMasterId,
    designMasterVersion: d.designMasterVersion,
    designFamily: d.designFamily,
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
    videoWidth: d.videoWidth,
    videoHeight: d.videoHeight,
    videoDurationSeconds: d.videoDurationSeconds,
    videoSizeBytes: d.videoSizeBytes,
    audioSection: d.audioSection,
    audioStartSeconds: d.audioStartSeconds,
    motionPreset: d.motionPreset,
    imageCropMode: d.imageCropMode,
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
    postedAt: d.postedAt,
    unlocked: true,
    sequenceIndex: d.sequenceIndex,
    sequenceTotal: d.sequenceTotal,
    sequenceState: d.sequenceState,
    sequenceUnlocked: d.sequenceUnlocked,
    prerequisiteDeliverableKey: d.prerequisiteDeliverableKey,
    prerequisiteDeliverableTitle: d.prerequisiteDeliverableTitle,
    dailyPaceLocked: d.dailyPaceLocked,
    canMarkPostedToday: d.canMarkPostedToday,
    nextPostEligibleDate: d.nextPostEligibleDate,
    dailyPaceReason: d.dailyPaceReason,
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
    videoStatus: p.videoStatus,
    videoHasAudio: p.videoHasAudio,
    videoPreviewUrl: p.videoPreviewUrl,
    videoWidth: p.videoWidth,
    videoHeight: p.videoHeight,
    videoDurationSeconds: p.videoDurationSeconds,
    videoSizeBytes: p.videoSizeBytes,
    audioSection: p.audioSection,
    audioStartSeconds: p.audioStartSeconds,
    motionPreset: p.motionPreset,
    imageCropMode: p.imageCropMode,
    caption: p.caption,
    cta: p.cta,
    hashtags: p.hashtags,
    platformCaptions: p.platformCaptions,
    updatedAt: p.updatedAt,
  };
}

function resolveMasterAudioInfoForPackage(pkg: ReleaseCampaignPackageRecord): {
  assetId?: string;
  durationSeconds?: number;
  hasAudio: boolean;
  rightsCleared: boolean;
} {
  try {
    const release = db.getReleaseByIdGlobal(pkg.releaseId);
    if (!release) return { hasAudio: false, rightsCleared: true };
    const elig = resolveStoryboardVideoEligibility(release);
    if (!elig.audioPath) {
      return {
        assetId: elig.audioAssetId,
        hasAudio: false,
        rightsCleared: elig.rightsCleared,
      };
    }
    const dur = probeAudioDurationSync(elig.audioPath);
    return {
      assetId: elig.audioAssetId,
      durationSeconds: dur,
      hasAudio: true,
      rightsCleared: elig.rightsCleared,
    };
  } catch {
    return { hasAudio: false, rightsCleared: true };
  }
}

export function sanitizeCampaignPackageForArtist(
  pkg: ReleaseCampaignPackageRecord | undefined | null
) {
  if (!pkg) return null;

  const masterAudioInfo = resolveMasterAudioInfoForPackage(pkg);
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
    templateSuiteId: normalizeCampaignTemplateSuiteId(pkg.templateSuiteId),
    templateSuiteName: pkg.templateSuiteName || getCampaignTemplateSuiteMeta(pkg.templateSuiteId).name,
    templateLibraryVersion: pkg.templateLibraryVersion,
    renderRevision: pkg.renderRevision,
    status: pkg.status,
    delivered: isDelivered,
    campaignSpanDays: pkg.campaignSpanDays,
    earliestScheduledDate: pkg.earliestScheduledDate,
    latestScheduledDate: pkg.latestScheduledDate,
    coverAnchored: pkg.coverAnchored,
    masterAudioInfo,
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
      approvedCount: pkg.qcSummary?.approvedCount ?? approvedDeliverables.length,
      pendingApprovalCount: pkg.qcSummary?.pendingApprovalCount ?? unapprovedDeliverables.length,
      adjustmentRequestedCount: pkg.qcSummary?.adjustmentRequestedCount ?? 0,
    },
    templateIntelligence: pkg.templateIntelligence
      ? {
          selectedFamily: pkg.templateIntelligence.selectedFamily,
          selectedFamilyName: pkg.templateIntelligence.selectedFamilyName,
          leadMasterId: pkg.templateIntelligence.leadMasterId,
          leadMasterName: pkg.templateIntelligence.leadMasterName,
          leadMasterVersion: pkg.templateIntelligence.leadMasterVersion,
          identityStatus: pkg.templateIntelligence.identityStatus,
          identityNotice: pkg.templateIntelligence.identityNotice,
        }
      : undefined,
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
  const progression = computeSequentialDeliverableProgression(visibleDeliverables);
  const sequencedVisibleDeliverables = progression.ordered.map((d) => {
    const meta = progression.byKey.get(d.key);
    return {
      ...d,
      ...(meta || {}),
    };
  });

  return {
    ...baseSummary,
    sequentialProgress: progression.summary,
    statusMessage: isDelivered
      ? `All ${pkg.deliverables.length} campaign assets and 10-post 1080×1080 Promo Pack are activated. Complete each deliverable in order — posting step ${progression.summary.currentStepIndex ?? progression.summary.total} unlocks the next.`
      : `${visibleDeliverables.length} of ${pkg.deliverables.length} campaign assets and ${visiblePromoPosts.length} of ${pkg.promoPack?.posts.length || 0} Promo Pack posters are approved and unlocked. Remaining items unlock automatically as admin approves them.`,
    deliverables: sequencedVisibleDeliverables.map(projectDeliverableForArtist),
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

export const DAILY_CAMPAIGN_POST_LIMIT = 1;

function resolveCampaignTimezone(tz?: string): string {
  if (!tz || typeof tz !== "string") return "UTC";
  try {
    Intl.DateTimeFormat("en-CA", { timeZone: tz.trim() }).format(new Date());
    return tz.trim();
  } catch {
    return "UTC";
  }
}

function getIsoDateOnlyInTz(isoOrDate: string | Date, timeZone?: string): string {
  const safeTz = resolveCampaignTimezone(timeZone);
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) {
    const raw = typeof isoOrDate === "string" ? isoOrDate.slice(0, 10) : "";
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : new Date().toISOString().slice(0, 10);
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const year = parts.find((p) => p.type === "year")?.value || "1970";
  const month = parts.find((p) => p.type === "month")?.value || "01";
  const day = parts.find((p) => p.type === "day")?.value || "01";
  return `${year}-${month}-${day}`;
}

export interface CampaignSequentialDeliverableMeta {
  sequenceIndex: number;
  sequenceTotal: number;
  sequenceState: "posted" | "unlocked" | "locked";
  sequenceUnlocked: boolean;
  prerequisiteDeliverableKey?: string;
  prerequisiteDeliverableTitle?: string;
  dailyPaceLocked?: boolean;
  canMarkPostedToday?: boolean;
  nextPostEligibleDate?: string | null;
  dailyPaceReason?: string;
}

export interface CampaignSequentialProgressSummary {
  total: number;
  postedCount: number;
  unlockedCount: number;
  lockedCount: number;
  currentStepIndex: number | null;
  currentDeliverableKey: string | null;
  currentDeliverableTitle: string | null;
  completedAll: boolean;
  dailyLimit: number;
  postedTodayCount: number;
  dailyCapReached: boolean;
  nextPostEligibleDate: string | null;
  lastPostedAt: string | null;
}

const CANONICAL_SEQUENCE_PRIORITY_MAP: Record<string, number> = {
  // Pre-Release / Foundation rollout order
  presave_smartlink_hero: 1,
  release_date_announcement: 2,
  pre_save_24h_reminder: 3,
  teaser_reel_storyboard_1: 4,
  countdown_7day_story: 5,
  dsp_curator_pitch_pack: 6,
  sound_dna_story_carousel: 7,
  cover_art_direction: 8,
  press_onesheet_bio: 9,
  // Release Day / Launch order
  out_now_hero_poster: 1,
  streaming_canvas_banners: 2,
  youtube_visualizer_thumb: 3,
  spotify_canvas_vertical_loop: 4,
  apple_music_motion_artwork: 5,
  visualizer_short_loop: 6,
  // Post-Release order
  fan_thank_you_card: 1,
  lyric_spotlight_quote: 2,
  performance_session_storyboard: 3,
  storytelling_track_breakdown: 4,
  listener_milestone_reaction: 5,
  month_one_recap_bridge: 6,
};

function getCanonicalStageRank(stage?: string): number {
  const st = String(stage || "").toLowerCase();
  if (st.includes("pre") || st.includes("foundation")) return 1;
  if (st.includes("launch") || st.includes("release_day")) return 2;
  if (st.includes("post")) return 3;
  return 4;
}

function getCanonicalPriorityRank(key?: string): number {
  const baseKey = String(key || "")
    .toLowerCase()
    .replace(/_slide_\d+$/, "");
  return CANONICAL_SEQUENCE_PRIORITY_MAP[baseKey] ?? 99;
}

export function getCanonicalDeliverableSequence<
  T extends { key: string; stage?: string; scheduledDate?: string }
>(deliverables: T[]): T[] {
  return [...(Array.isArray(deliverables) ? deliverables : [])].sort((a, b) => {
    const stageDiff = getCanonicalStageRank(a.stage) - getCanonicalStageRank(b.stage);
    if (stageDiff !== 0) return stageDiff;
    const priorityDiff = getCanonicalPriorityRank(a.key) - getCanonicalPriorityRank(b.key);
    if (priorityDiff !== 0) return priorityDiff;
    const dateDiff = String(a.scheduledDate || "").localeCompare(String(b.scheduledDate || ""));
    if (dateDiff !== 0) return dateDiff;
    return String(a.key || "").localeCompare(String(b.key || ""));
  });
}

export function computeSequentialDeliverableProgression<
  T extends {
    key: string;
    title: string;
    stage?: string;
    scheduledDate?: string;
    artistStatus?: string;
    postedAt?: string;
    artistUpdatedAt?: string;
    timezone?: string;
  }
>(
  deliverables: T[],
  options?: { nowIso?: string; timezone?: string }
): {
  ordered: T[];
  byKey: Map<string, CampaignSequentialDeliverableMeta>;
  summary: CampaignSequentialProgressSummary;
} {
  const ordered = getCanonicalDeliverableSequence(deliverables);
  const total = ordered.length;
  const byKey = new Map<string, CampaignSequentialDeliverableMeta>();

  const refTz = resolveCampaignTimezone(
    options?.timezone || ordered.find((d) => d.timezone)?.timezone || "UTC"
  );
  const todayIso = getIsoDateOnlyInTz(options?.nowIso || new Date().toISOString(), refTz);
  const tomorrowIso = addDaysToIsoDate(todayIso, 1);

  let firstUnpostedIndex = -1;
  let postedCount = 0;
  let postedTodayCount = 0;
  let lastPostedAt: string | null = null;

  for (let i = 0; i < ordered.length; i++) {
    const d = ordered[i];
    if (d.artistStatus === "posted") {
      postedCount += 1;
      const stamped = d.postedAt || d.artistUpdatedAt;
      if (stamped) {
        if (!lastPostedAt || stamped > lastPostedAt) {
          lastPostedAt = stamped;
        }
        if (getIsoDateOnlyInTz(stamped, refTz) === todayIso) {
          postedTodayCount += 1;
        }
      }
    } else if (firstUnpostedIndex === -1) {
      firstUnpostedIndex = i;
    }
  }

  const dailyCapReached = postedTodayCount >= DAILY_CAMPAIGN_POST_LIMIT;
  const nextPostEligibleDate = dailyCapReached ? tomorrowIso : null;

  let unlockedCount = 0;
  let lockedCount = 0;
  for (let i = 0; i < ordered.length; i++) {
    const d = ordered[i];
    const sequenceIndex = i + 1;
    if (d.artistStatus === "posted") {
      byKey.set(d.key, {
        sequenceIndex,
        sequenceTotal: total,
        sequenceState: "posted",
        sequenceUnlocked: true,
        dailyPaceLocked: false,
        canMarkPostedToday: false,
        nextPostEligibleDate: null,
      });
    } else if (i === firstUnpostedIndex) {
      unlockedCount += 1;
      byKey.set(d.key, {
        sequenceIndex,
        sequenceTotal: total,
        sequenceState: "unlocked",
        sequenceUnlocked: true,
        dailyPaceLocked: dailyCapReached,
        canMarkPostedToday: !dailyCapReached,
        nextPostEligibleDate: dailyCapReached ? tomorrowIso : todayIso,
        ...(dailyCapReached
          ? {
              dailyPaceReason: `Today's campaign post is complete (${postedTodayCount}/${DAILY_CAMPAIGN_POST_LIMIT}). Preview and prep now — posting unlocks on ${tomorrowIso}.`,
            }
          : {}),
      });
    } else {
      lockedCount += 1;
      const prereq = firstUnpostedIndex >= 0 ? ordered[firstUnpostedIndex] : undefined;
      byKey.set(d.key, {
        sequenceIndex,
        sequenceTotal: total,
        sequenceState: "locked",
        sequenceUnlocked: false,
        prerequisiteDeliverableKey: prereq?.key,
        prerequisiteDeliverableTitle: prereq?.title,
        dailyPaceLocked: dailyCapReached,
        canMarkPostedToday: false,
        nextPostEligibleDate: dailyCapReached ? tomorrowIso : null,
      });
    }
  }

  const currentDeliverable = firstUnpostedIndex >= 0 ? ordered[firstUnpostedIndex] : undefined;

  return {
    ordered,
    byKey,
    summary: {
      total,
      postedCount,
      unlockedCount,
      lockedCount,
      currentStepIndex: firstUnpostedIndex >= 0 ? firstUnpostedIndex + 1 : null,
      currentDeliverableKey: currentDeliverable?.key ?? null,
      currentDeliverableTitle: currentDeliverable?.title ?? null,
      completedAll: total > 0 && postedCount === total,
      dailyLimit: DAILY_CAMPAIGN_POST_LIMIT,
      postedTodayCount,
      dailyCapReached,
      nextPostEligibleDate,
      lastPostedAt,
    },
  };
}

export function attachSequentialProgressionToPackage<T extends { deliverables?: any[]; sequentialProgress?: any }>(
  pkg: T
): T {
  if (!pkg || !Array.isArray(pkg.deliverables) || pkg.deliverables.length === 0) {
    return pkg;
  }
  const progression = computeSequentialDeliverableProgression(pkg.deliverables);
  return {
    ...pkg,
    sequentialProgress: progression.summary,
    deliverables: pkg.deliverables.map((d) => ({
      ...d,
      ...(progression.byKey.get(d.key) || {}),
    })),
  };
}

export function updateArtistDeliverableProgress(params: {
  workspaceId: string;
  releaseId: string;
  deliverableKey: string;
  artistStatus: ArtistCampaignTaskStatus;
  artistNote?: string;
  allowActivatedExecution?: boolean;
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
  const canExecuteAll = pkg.status === "delivered" || Boolean(params.allowActivatedExecution);
  if (!canExecuteAll && targetRecord.approvalStatus !== "approved") {
    const err: any = new Error("Campaign deliverable is awaiting founder approval before execution tracking.");
    err.statusCode = 409;
    throw err;
  }

  // Enforce sequential campaign progression across eligible deliverables.
  // Legitimate correction (reverting a previously posted item) is always permitted without deleting records.
  const eligibleDeliverables = canExecuteAll
    ? pkg.deliverables
    : pkg.deliverables.filter((d) => d.approvalStatus === "approved");
  const progression = computeSequentialDeliverableProgression(eligibleDeliverables);
  const targetSeq = progression.byKey.get(targetRecord.key);
  if (
    targetSeq &&
    targetSeq.sequenceState === "locked" &&
    params.artistStatus !== "not_started"
  ) {
    const prereqTitle = targetSeq.prerequisiteDeliverableTitle || "the previous campaign step";
    const err: any = new Error(
      `Complete and mark "${prereqTitle}" as posted before unlocking "${targetRecord.title}".`
    );
    err.statusCode = 409;
    err.code = "SEQUENTIAL_UNLOCK_LOCKED";
    err.prerequisiteDeliverableKey = targetSeq.prerequisiteDeliverableKey;
    err.prerequisiteDeliverableTitle = targetSeq.prerequisiteDeliverableTitle;
    throw err;
  }

  // Enforce daily campaign pacing cap (max 1 newly posted deliverable per calendar day).
  // Reverting/correcting an already-posted step is always permitted.
  if (
    params.artistStatus === "posted" &&
    targetRecord.artistStatus !== "posted" &&
    progression.summary.dailyCapReached
  ) {
    const nextDate = progression.summary.nextPostEligibleDate || "tomorrow";
    const err: any = new Error(
      `Daily campaign pace reached (${DAILY_CAMPAIGN_POST_LIMIT} post per day). You already posted today's step — "${targetRecord.title}" unlocks for posting on ${nextDate}.`
    );
    err.statusCode = 409;
    err.code = "DAILY_POST_LIMIT_REACHED";
    err.nextPostEligibleDate = nextDate;
    err.dailyLimit = DAILY_CAMPAIGN_POST_LIMIT;
    err.postedTodayCount = progression.summary.postedTodayCount;
    throw err;
  }

  const now = new Date().toISOString();
  const nextPostedAt =
    params.artistStatus === "posted"
      ? targetRecord.artistStatus === "posted" && targetRecord.postedAt
        ? targetRecord.postedAt
        : now
      : undefined;
  const target = {
    ...pkg.deliverables[idx],
    artistStatus: params.artistStatus,
    artistNote: params.artistNote !== undefined ? params.artistNote.trim().slice(0, 500) : pkg.deliverables[idx].artistNote,
    artistUpdatedAt: now,
    postedAt: nextPostedAt,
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
    `Deliverable: ${deliverable.title} (${deliverable.offsetLabel}${
      isAfterReleaseDayDeliverable(deliverable)
        ? deliverable.suggestedTimeLocal
          ? ` · Best time: ${deliverable.suggestedTimeLocal} ${deliverable.timezone || "UTC"}`
          : ""
        : ` · Scheduled: ${deliverable.scheduledDate}${
            deliverable.suggestedTimeLocal ? ` ${deliverable.suggestedTimeLocal} ${deliverable.timezone || "UTC"}` : ""
          }`
    })`,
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

function sanitizePdfText(raw: string): string {
  return String(raw || "")
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, "");
}

function parseHexRgb(hex?: string): [number, number, number] {
  const clean = String(hex || "").replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [255, 30, 30];
}

export function buildCampaignDeliverablePdfBuffer(
  deliverable: CampaignDeliverableRecord,
  releaseTitle: string,
  artistName: string,
  accentHex?: string
): Buffer {
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });
  const [ar, ag, ab] = parseHexRgb(accentHex);
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 54) {
      pdf.addPage();
      pdf.setFillColor(ar, ag, ab);
      pdf.rect(0, 0, pageWidth, 4, "F");
      y = 48;
    }
  };

  // Top accent strip
  pdf.setFillColor(ar, ag, ab);
  pdf.rect(0, 0, pageWidth, 6, "F");

  // Masthead
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(ar, ag, ab);
  pdf.text(sanitizePdfText(`KEEDOHUB CAMPAIGN BRIEF  ·  ${deliverable.stageLabel.toUpperCase()}`), margin, y);
  y += 18;

  pdf.setFontSize(19);
  pdf.setTextColor(15, 23, 42);
  const titleLines = pdf.splitTextToSize(sanitizePdfText(deliverable.title), maxWidth) as string[];
  for (const line of titleLines) {
    pdf.text(line, margin, y);
    y += 22;
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(71, 85, 105);
  const scheduleMeta = isAfterReleaseDayDeliverable(deliverable)
    ? `${deliverable.offsetLabel}${
        deliverable.suggestedTimeLocal ? ` · ${deliverable.suggestedTimeLocal} (${deliverable.timezone || "UTC"})` : ""
      }`
    : `${deliverable.offsetLabel} · Scheduled ${deliverable.scheduledDate}${
        deliverable.suggestedTimeLocal ? ` at ${deliverable.suggestedTimeLocal} (${deliverable.timezone || "UTC"})` : ""
      }`;
  pdf.text(sanitizePdfText(`${releaseTitle} — ${artistName}  ·  ${scheduleMeta}`), margin, y);
  y += 14;

  pdf.setDrawColor(ar, ag, ab);
  pdf.setLineWidth(1.5);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 22;

  const writeSection = (label: string, body: string) => {
    const cleanBody = sanitizePdfText(body).trim();
    if (!cleanBody) return;
    ensureSpace(44);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(sanitizePdfText(label.toUpperCase()), margin, y);
    y += 13;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    pdf.setTextColor(30, 41, 59);
    const wrapped = pdf.splitTextToSize(cleanBody, maxWidth) as string[];
    for (const line of wrapped) {
      ensureSpace(16);
      pdf.text(line, margin, y);
      y += 14;
    }
    y += 10;
  };

  if (deliverable.headline || deliverable.subline || deliverable.purpose) {
    const angleText = [
      deliverable.headline ? `Headline: ${deliverable.headline}` : "",
      deliverable.subline ? `Subline: ${deliverable.subline}` : "",
      deliverable.purpose ? `Purpose: ${deliverable.purpose}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    writeSection("Creative Angle & Direction", angleText);
  }

  writeSection("Ready-to-Post Caption", deliverable.caption);

  if (deliverable.platformCaptions && Object.keys(deliverable.platformCaptions).length > 0) {
    const platBlock = Object.entries(deliverable.platformCaptions)
      .map(([plat, txt]) => `[${plat.toUpperCase()}]\n${txt}`)
      .join("\n\n");
    writeSection("Platform-Tailored Captions", platBlock);
  }

  const actionBlock = [
    deliverable.hashtags?.length ? `Hashtags: ${deliverable.hashtags.join(" ")}` : "",
    deliverable.cta ? `Call to Action: ${deliverable.cta}` : "",
    deliverable.smartLinkUrl ? `Target Link: ${deliverable.smartLinkUrl}` : "",
    deliverable.provenanceLabel ? `Asset Type: ${deliverable.provenanceLabel}` : "",
    deliverable.primaryDimensions?.label ? `Master Size: ${deliverable.primaryDimensions.label}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  writeSection("Distribution Copy & Specs", actionBlock);

  if (deliverable.platformVariants?.length) {
    const variantsBlock = deliverable.platformVariants
      .map(
        (v) =>
          `- ${v.platform} (${v.placement}): ${v.width}x${v.height} (${v.aspectRatio})${v.notes ? ` — ${v.notes}` : ""}`
      )
      .join("\n");
    writeSection("Standardized Export Formats", variantsBlock);
  }

  if (deliverable.storyboard) {
    const sbBlock = [
      `Duration: ${deliverable.storyboard.durationSeconds}s · Hook Window: ${deliverable.storyboard.hookWindow}`,
      ...deliverable.storyboard.shots.map(
        (s) => `[${s.timecode}] ${s.visualAction} | Overlay: "${s.textOverlay}" | Audio: ${s.audioCue}`
      ),
    ].join("\n");
    writeSection("Shot-by-Shot Video Storyboard", sbBlock);
  }

  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(120, 128, 140);
    pdf.text(sanitizePdfText(`${releaseTitle} · ${deliverable.key} · KeedoHub Campaign Brief`), margin, pageHeight - 24);
    pdf.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 24, { align: "right" });
  }

  return Buffer.from(pdf.output("arraybuffer"));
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
  const dnaReadiness = evaluateDnaReadiness(
    release,
    artistDNA,
    verifiedCoverPath,
    undefined,
    pkg.creativeIdentityVersionId || pkg.contextBrief?.creativeIdentityVersionId || null
  );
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
    const dnaReadiness = evaluateDnaReadiness(
      release,
      artistDNA,
      verifiedCoverPath,
      undefined,
      pkg.creativeIdentityVersionId || pkg.contextBrief?.creativeIdentityVersionId || null
    );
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

    const promoCaptionContext = extractArtistCaptionIntelligenceContext(db, release.workspaceId);
    const otherPromoCaptions = (pkg.promoPack.posts || [])
      .filter((p) => p.key !== target.key && p.caption)
      .map((p) => p.caption as string);
    if (target.caption) otherPromoCaptions.push(target.caption);
    const promoSmartLink = resolveSmartLink(release, "release_day");
    const refreshedPromoCopy = buildIntelligentPromoPostCopy({
      postKey: target.key,
      postTitle: target.title,
      creativePurpose: target.creativePurpose,
      index: target.index + nextVersion,
      artistContext: promoCaptionContext,
      releaseTitle: release.title,
      releaseType: release.releaseType || "Single",
      releaseDate: release.releaseDate,
      songStory: guidance ? `${guidance} — ${release.songStory || ""}` : release.songStory,
      smartLinkUrl: promoSmartLink,
      details: mergedDetails as Record<string, string | undefined>,
      previousCaptionsInPack: otherPromoCaptions,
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
    target.caption = refreshedPromoCopy.caption;
    target.cta = refreshedPromoCopy.cta;
    target.hashtags = refreshedPromoCopy.hashtags;
    target.platformCaptions = refreshedPromoCopy.platformCaptions;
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

export async function renderPromoPackMediaBufferAsync(params: {
  release: ReleaseRecord;
  targetUrl: string;
}): Promise<Buffer | null> {
  const { release, targetUrl } = params;
  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord | undefined;
  const promoPack = pkg?.promoPack;
  if (!pkg || !promoPack) return null;

  const isContactSheet = promoPack.contactSheetUrl === targetUrl;
  const matchedPost = promoPack.posts?.find((p) => p.visualPreviewUrl === targetUrl);
  if (!isContactSheet && !matchedPost) return null;

  const artistDNA = db.getArtistDNA(release.workspaceId);
  const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl, release);
  const verifiedArtistPhotoPath = resolveVerifiedArtistPhotoPath(release.workspaceId, artistDNA, release);
  const dnaReadiness = evaluateDnaReadiness(
    release,
    artistDNA,
    verifiedCoverPath,
    undefined,
    pkg.creativeIdentityVersionId || pkg.contextBrief?.creativeIdentityVersionId || null
  );
  const genre = release.genre || artistDNA?.genre || "Contemporary";
  const mergedDetails = extractPromoDetailsFromContext(
    release.workspaceId,
    release,
    artistDNA,
    promoPack.promoDetails
  );

  const renderSinglePost = async (post: PromoPackPostRecord): Promise<Buffer | null> => {
    const tpl = getPromoPackTemplateByKey(post.key);
    if (!tpl) return null;
    const renderRes = await renderPromoPackPosterPngAsync({
      postTemplate: tpl,
      artistName: pkg.artistName,
      releaseTitle: release.title,
      releaseType: release.releaseType || "Single",
      genre,
      releaseDate: release.releaseDate,
      songStory: release.songStory,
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
      seedOffset: post.versionNumber || 1,
    });
    return renderRes.buffer?.length ? renderRes.buffer : null;
  };

  if (matchedPost) {
    return renderSinglePost(matchedPost);
  }

  // Contact sheet self-heal: reuse cached disk posters when available, else regenerate on demand
  const tileItems = [];
  for (const p of promoPack.posts || []) {
    const pngBuffer = readPromoPackPostPngBuffer(release.workspaceId, p) || (await renderSinglePost(p));
    if (!pngBuffer) continue;
    tileItems.push({
      index: p.index,
      key: p.key,
      title: p.title,
      compositionDirection: p.compositionDirection,
      hasPlaceholders: p.hasPlaceholders,
      pngBuffer,
    });
  }
  if (tileItems.length === 0) return null;
  return renderPromoPackContactSheetPngAsync({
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
    honestNotice: promoPack.honestNotices?.[0] || "10-Post 1080x1080 Artist Promo Pack",
    items: tileItems,
  });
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
    `INCLUDED DESIGNS & COPY:`,
    ...pkg.promoPack.posts.map((p) =>
      [
        `${String(p.index).padStart(2, "0")}. ${p.title} (${p.width}x${p.height}) — ${p.compositionDirection}${
          p.hasPlaceholders ? ` | Placeholders: ${p.missingPlaceholders.join(", ")}` : ""
        }`,
        p.caption ? `    Caption: ${p.caption}` : "",
        p.cta ? `    CTA: ${p.cta}` : "",
        p.hashtags?.length ? `    Hashtags: ${p.hashtags.join(" ")}` : "",
      ]
        .filter(Boolean)
        .join("\n")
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

export async function renderCustomCampaignDeliverableMotionAsync(params: {
  workspaceId: string;
  releaseId: string;
  deliverableKey: string;
  audioSection?: AudioSectionPreset;
  startSeconds?: number;
  durationSeconds?: number;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
  showWaveform?: boolean;
  variantId?: string;
  overrides?: CampaignVariantRenderOverrides;
}): Promise<{
  campaignPackage: ReturnType<typeof sanitizeCampaignPackageForArtist>;
  deliverable: ReturnType<typeof projectDeliverableForArtist>;
}> {
  if (!isFfmpegAvailable()) {
    const err: any = new Error("FFmpeg video rendering is unavailable on this server environment.");
    err.statusCode = 503;
    throw err;
  }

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

  const target = { ...pkg.deliverables[idx] };
  if (pkg.status !== "delivered" && target.approvalStatus !== "approved") {
    const err: any = new Error("Deliverable unlocks for Motion Studio rendering after Founder approval.");
    err.statusCode = 409;
    throw err;
  }

  const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl, release);
  if (!verifiedCoverPath) {
    const err: any = new Error("Master release cover artwork is required before rendering Motion MP4.");
    err.statusCode = 409;
    throw err;
  }

  const elig = resolveStoryboardVideoEligibility(release);
  const audioForRender = elig.rightsCleared ? elig.audioPath : null;
  if (elig.audioPath && !elig.rightsCleared) {
    const err: any = new Error("Master audio muxing is paused until sample clearance is marked cleared in Splits & Rights.");
    err.statusCode = 409;
    throw err;
  }

  const defCfg = resolveDefaultMotionConfig(target.key, target.storyboard?.durationSeconds);
  const cleanOverrides = sanitizeRenderOverrides(params.overrides);
  const variantSpec = buildArtboardInputForVariant({
    release,
    deliverable: target,
    variantId: params.variantId,
    overrides: cleanOverrides,
  });

  // Render tailored poster PNG (honoring variant, theme, accent, inline headline/date/CTA) into tmp file
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-motion-poster-"));
  let posterPath: string | null = null;
  try {
    const posterRendered = await renderArtboardPngBufferAsync(variantSpec.input);
    const tmpPoster = path.join(tmpDir, "poster.png");
    fs.writeFileSync(tmpPoster, posterRendered.buffer);
    posterPath = tmpPoster;

    const requestedSection = normalizeAudioSection(params.audioSection, defCfg.audioSection);
    const requestedMotion = normalizeMotionPreset(params.motionPreset, defCfg.motionPreset);
    const requestedCrop = normalizeImageCropMode(params.imageCropMode, defCfg.imageCropMode);
    const durationSeconds = Math.max(4, Math.min(18, Number(params.durationSeconds || defCfg.durationSeconds)));
    const showWaveform =
      typeof params.showWaveform === "boolean"
        ? params.showWaveform
        : target.key === "spotify_canvas_vertical_loop"
        ? false
        : defCfg.showWaveform;

    const vidRes = await renderVideoDeliverableMp4Async({
      workspaceId: release.workspaceId,
      releaseId: release.id,
      deliverableKey: target.key,
      coverPath: verifiedCoverPath,
      posterPath,
      audioPath: audioForRender,
      durationSeconds,
      audioSection: requestedSection,
      audioStartSeconds: params.startSeconds,
      motionPreset: requestedMotion,
      imageCropMode: requestedCrop,
      width: variantSpec.width,
      height: variantSpec.height,
      accentColor: cleanOverrides.accentColor || pkg.contextBrief?.visualPalette?.[2] || "#FF1E1E",
      showWaveform,
    });

    if (!vidRes.success || !vidRes.publicUrl) {
      const err: any = new Error(vidRes.error || "Failed to render Motion MP4");
      err.statusCode = 500;
      throw err;
    }

    promoteCampaignMediaRetention(vidRes.publicUrl, "delivered");

    target.videoStatus = "rendered_mp4";
    target.videoHasAudio = Boolean(vidRes.hasAudio);
    target.videoPreviewUrl = vidRes.publicUrl;
    target.videoWidth = vidRes.width;
    target.videoHeight = vidRes.height;
    target.videoDurationSeconds = vidRes.durationSeconds;
    target.videoSizeBytes = vidRes.sizeBytes;
    target.audioSection = vidRes.audioSection;
    target.audioStartSeconds = vidRes.audioStartSeconds;
    target.motionPreset = vidRes.motionPreset;
    target.imageCropMode = vidRes.imageCropMode;
    target.exportFormats = Array.from(new Set([...(target.exportFormats || ["png", "txt", "json"]), "mp4"]));
    pkg.deliverables[idx] = target;

    recomputePackageSummary(pkg);
    db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);

    return {
      campaignPackage: sanitizeCampaignPackageForArtist(pkg),
      deliverable: projectDeliverableForArtist(target),
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

export async function renderCustomPromoPackMotionAsync(params: {
  workspaceId: string;
  releaseId: string;
  postKey: string;
  audioSection?: AudioSectionPreset;
  startSeconds?: number;
  durationSeconds?: number;
  motionPreset?: MotionPreset;
  imageCropMode?: ImageCropMode;
  showWaveform?: boolean;
}): Promise<{
  campaignPackage: ReturnType<typeof sanitizeCampaignPackageForArtist>;
  post: ReturnType<typeof projectPromoPostForArtist>;
}> {
  if (!isFfmpegAvailable()) {
    const err: any = new Error("FFmpeg video rendering is unavailable on this server environment.");
    err.statusCode = 503;
    throw err;
  }

  const release = db.getReleases(params.workspaceId, { includeArchived: true }).find(
    (r) => r.id === params.releaseId
  );
  if (!release || !release.campaignPackage) {
    const err: any = new Error("Campaign package not found for this release");
    err.statusCode = 404;
    throw err;
  }

  const pkg = release.campaignPackage as ReleaseCampaignPackageRecord;
  if (!pkg.promoPack) {
    const err: any = new Error("10-Post Promo Pack not found for this release");
    err.statusCode = 404;
    throw err;
  }

  const idx = pkg.promoPack.posts.findIndex((p) => p.key === params.postKey || p.id === params.postKey);
  if (idx === -1) {
    const err: any = new Error("Promo Pack post not found");
    err.statusCode = 404;
    throw err;
  }

  const target = { ...pkg.promoPack.posts[idx] };
  if (pkg.status !== "delivered" && target.approvalStatus !== "approved") {
    const err: any = new Error("Promo post unlocks for Motion rendering after Founder approval.");
    err.statusCode = 409;
    throw err;
  }

  const artistDNA = db.getArtistDNA(release.workspaceId);
  const verifiedCoverPath = resolveVerifiedCoverPath(release.coverUrl, release);
  const verifiedArtistPhotoPath = resolveVerifiedArtistPhotoPath(release.workspaceId, artistDNA, release);
  const posterPathOnDisk = resolveVerifiedCoverPath(target.visualPreviewUrl);
  const primaryVisual = verifiedCoverPath || verifiedArtistPhotoPath || posterPathOnDisk;
  if (!primaryVisual) {
    const err: any = new Error("Cover artwork or promo poster image is required before rendering Motion MP4.");
    err.statusCode = 409;
    throw err;
  }

  const elig = resolveStoryboardVideoEligibility(release);
  if (elig.audioPath && !elig.rightsCleared) {
    const err: any = new Error("Master audio muxing is paused until sample clearance is marked cleared in Splits & Rights.");
    err.statusCode = 409;
    throw err;
  }
  const audioForRender = elig.rightsCleared ? elig.audioPath : null;

  const defCfg = resolveDefaultMotionConfig(target.key, 8);
  const requestedSection = normalizeAudioSection(params.audioSection, defCfg.audioSection);
  const requestedMotion = normalizeMotionPreset(params.motionPreset, defCfg.motionPreset);
  const requestedCrop = normalizeImageCropMode(params.imageCropMode, defCfg.imageCropMode);
  const durationSeconds = Math.max(4, Math.min(18, Number(params.durationSeconds || defCfg.durationSeconds)));
  const showWaveform = typeof params.showWaveform === "boolean" ? params.showWaveform : true;

  const vidRes = await renderVideoDeliverableMp4Async({
    workspaceId: release.workspaceId,
    releaseId: release.id,
    deliverableKey: target.key,
    coverPath: primaryVisual,
    posterPath: posterPathOnDisk,
    audioPath: audioForRender,
    durationSeconds,
    audioSection: requestedSection,
    audioStartSeconds: params.startSeconds,
    motionPreset: requestedMotion,
    imageCropMode: requestedCrop,
    width: 1080,
    height: 1080,
    accentColor: pkg.contextBrief?.visualPalette?.[2] || "#FF1E1E",
    showWaveform,
  });

  if (!vidRes.success || !vidRes.publicUrl) {
    const err: any = new Error(vidRes.error || "Failed to render Promo Motion MP4");
    err.statusCode = 500;
    throw err;
  }

  promoteCampaignMediaRetention(vidRes.publicUrl, "delivered");

  target.videoStatus = "rendered_mp4";
  target.videoHasAudio = Boolean(vidRes.hasAudio);
  target.videoPreviewUrl = vidRes.publicUrl;
  target.videoWidth = vidRes.width;
  target.videoHeight = vidRes.height;
  target.videoDurationSeconds = vidRes.durationSeconds;
  target.videoSizeBytes = vidRes.sizeBytes;
  target.audioSection = vidRes.audioSection;
  target.audioStartSeconds = vidRes.audioStartSeconds;
  target.motionPreset = vidRes.motionPreset;
  target.imageCropMode = vidRes.imageCropMode;
  target.updatedAt = new Date().toISOString();
  pkg.promoPack.posts[idx] = target;

  recomputePackageSummary(pkg);
  db.setReleaseCampaignPackage(release.id, release.workspaceId, pkg);

  return {
    campaignPackage: sanitizeCampaignPackageForArtist(pkg),
    post: projectPromoPostForArtist(target),
  };
}


