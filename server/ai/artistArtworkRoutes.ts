import crypto from "node:crypto";
import type { NextFunction, Request, Response, Router } from "express";
import { getApprovedCreativeIdentity } from "../domain/creativeIdentityGovernance";
import { resolveCreativeBrainContext } from "../domain/creativeBrainEngine";
import { validateCreativeCompositionQc } from "../domain/creativeQualityControl";
import {
  db,
  type AdminArtworkStudioConfigRecord,
  type ArtistArtworkProjectRecord,
  type ArtistArtworkReferenceRecord,
  type ArtistArtworkRevisionRecord,
} from "../db";
import {
  compileIllustratedArtworkSpec,
  getActiveArtworkProvider,
  resolveArtworkDirections,
  resolveReleaseCoverDirections,
  type ArtworkAspectRatio,
  type IllustratedVisualDirection,
} from "./illustratedArtworkEngine";
import {
  evaluateArtworkQcReport,
  getCanonicalDirectionOverrides,
  getCanonicalStyleRegistry,
} from "./coverArtBrainService";
import {
  inspectCoverImageBuffer,
  MAX_REFERENCE_IMAGE_BYTES,
  normalizeDeclaredImageMime,
  storeCoverImageDurable,
  validateStrictBase64Payload,
} from "../audio/imageInspector";
import {
  deletePrivateArtworkFile,
  readPrivateArtworkBuffer,
  readPrivateArtworkBufferDurable,
  renderArtworkMasterExport,
  storePrivateArtworkBuffer,
  type ArtworkTypographyAlignment,
  type ArtworkTypographyContrastMode,
  type ArtworkTypographyFontStyle,
  type ArtworkTypographyPosition,
  type ArtworkTypographySpec,
} from "../audio/artworkStudioStorage";
import {
  normalizeEvergreenAccess,
  resolveArtistCreativeCatalog,
} from "../domain/artistProductCatalog";
import { isFullSystemAdmin } from "../security/guards";

export interface ArtistArtworkRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceAccess: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceIdentity: (
    expected: "artist" | "brand"
  ) => (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (
    roles?: ("super_admin" | "admin" | "support")[]
  ) => (req: any, res: Response, next: NextFunction) => void;
  aiRateLimit: (req: Request, res: Response, next: NextFunction) => void;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
  canDeleteWorkspaceContent: (user: any, workspaceId: string) => boolean;
  validateBoundedString: (
    val: unknown,
    fieldName: string,
    opts?: { required?: boolean; maxLength?: number; minLength?: number }
  ) => { ok: boolean; value: string; error: string };
}

const VALID_ASPECT_RATIOS = new Set<ArtworkAspectRatio>(["1:1", "4:5", "16:9", "9:16"]);
const VALID_ARTWORK_PURPOSES = new Set<"cover_artwork" | "artist_visual" | "promotional_artwork">([
  "cover_artwork",
  "artist_visual",
  "promotional_artwork",
]);
const VALID_REF_PURPOSES = new Set(["style", "likeness", "composition", "palette"]);
const VALID_TYPO_POSITIONS = new Set<ArtworkTypographyPosition>([
  "top",
  "center",
  "bottom",
  "split_top_bottom",
]);
const VALID_TYPO_ALIGNMENTS = new Set<ArtworkTypographyAlignment>(["left", "center", "right"]);
const VALID_TYPO_FONTS = new Set<ArtworkTypographyFontStyle>([
  "editorial_bold",
  "comic_display",
  "classic_serif",
  "mono_street",
]);
const VALID_TYPO_CONTRAST = new Set<ArtworkTypographyContrastMode>([
  "scrim_dark",
  "scrim_light",
  "solid_strip",
  "shadow_only",
]);

const DEFAULT_ARTWORK_STUDIO_CONFIG: AdminArtworkStudioConfigRecord = {
  enabled: true,
  activeProviderId: "gemini_image",
  preferredModel: "",
  allowReferenceUpload: true,
  allowFreeTierGeneration: false,
  maxRefUploadsPerProject: 4,
  dailyThrottlePerWorkspace: 40,
  blockedTerms: [],
  requireModerationBeforePublic: false,
};

// Track active generation abort controllers per project to support immediate cancellation
const activeGenerationControllers = new Map<string, AbortController>();

function getResolvedAdminArtworkConfig(): AdminArtworkStudioConfigRecord {
  const stored = db.getPlatformSettings()?.artistArtworkConfig;
  return {
    ...DEFAULT_ARTWORK_STUDIO_CONFIG,
    ...(stored || {}),
    blockedTerms: Array.isArray(stored?.blockedTerms) ? stored.blockedTerms : [],
  };
}

function getAllResolvedDirections(): IllustratedVisualDirection[] {
  const overrides = getCanonicalDirectionOverrides();
  return resolveArtworkDirections(overrides);
}

function getAllResolvedCoverAndIdentityDirections(): IllustratedVisualDirection[] {
  const overrides = getCanonicalDirectionOverrides();
  return [...resolveReleaseCoverDirections(overrides), ...resolveArtworkDirections(overrides)];
}

function sanitizeHexColor(input: unknown, fallback: string): string {
  const clean = String(input || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean) || /^#[0-9a-fA-F]{3}$/.test(clean)) {
    return clean.toUpperCase();
  }
  return fallback;
}

function clampScale(value: unknown, fallback = 1): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0.7, Math.min(1.5, Math.round(n * 100) / 100));
}

function buildDefaultTypography(params: {
  artistName: string;
  releaseTitle: string;
  fontStyle?: ArtworkTypographyFontStyle;
  existing?: Partial<ArtworkTypographySpec> | null;
}): ArtworkTypographySpec {
  const ex = params.existing || {};
  return {
    enabled: ex.enabled !== undefined ? Boolean(ex.enabled) : true,
    cleanTextFree: Boolean(ex.cleanTextFree),
    artistName:
      ex.artistName !== undefined ? String(ex.artistName).slice(0, 120) : params.artistName,
    releaseTitle:
      ex.releaseTitle !== undefined ? String(ex.releaseTitle).slice(0, 140) : params.releaseTitle,
    subtitle: ex.subtitle ? String(ex.subtitle).slice(0, 140) : "",
    explicitAdvisory: Boolean(ex.explicitAdvisory),
    position: VALID_TYPO_POSITIONS.has(ex.position as any)
      ? (ex.position as ArtworkTypographyPosition)
      : "bottom",
    alignment: VALID_TYPO_ALIGNMENTS.has(ex.alignment as any)
      ? (ex.alignment as ArtworkTypographyAlignment)
      : "center",
    fontStyle: VALID_TYPO_FONTS.has(ex.fontStyle as any)
      ? (ex.fontStyle as ArtworkTypographyFontStyle)
      : params.fontStyle || "editorial_bold",
    titleSizeScale: clampScale(ex.titleSizeScale, 1),
    artistSizeScale: clampScale(ex.artistSizeScale, 1),
    textColor: sanitizeHexColor(ex.textColor, "#FFFFFF"),
    accentColor: sanitizeHexColor(ex.accentColor, "#D4A373"),
    contrastMode: VALID_TYPO_CONTRAST.has(ex.contrastMode as any)
      ? (ex.contrastMode as ArtworkTypographyContrastMode)
      : "scrim_dark",
    uppercase: ex.uppercase !== undefined ? Boolean(ex.uppercase) : true,
  };
}

function sanitizeTypographyPatch(
  raw: any,
  current: ArtworkTypographySpec
): ArtworkTypographySpec {
  if (!raw || typeof raw !== "object") return current;
  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : current.enabled,
    cleanTextFree:
      raw.cleanTextFree !== undefined ? Boolean(raw.cleanTextFree) : current.cleanTextFree,
    artistName:
      raw.artistName !== undefined
        ? String(raw.artistName || "").trim().slice(0, 120)
        : current.artistName,
    releaseTitle:
      raw.releaseTitle !== undefined
        ? String(raw.releaseTitle || "").trim().slice(0, 140)
        : current.releaseTitle,
    subtitle:
      raw.subtitle !== undefined
        ? String(raw.subtitle || "").trim().slice(0, 140)
        : current.subtitle || "",
    explicitAdvisory:
      raw.explicitAdvisory !== undefined
        ? Boolean(raw.explicitAdvisory)
        : current.explicitAdvisory,
    position: VALID_TYPO_POSITIONS.has(raw.position) ? raw.position : current.position,
    alignment: VALID_TYPO_ALIGNMENTS.has(raw.alignment) ? raw.alignment : current.alignment,
    fontStyle: VALID_TYPO_FONTS.has(raw.fontStyle) ? raw.fontStyle : current.fontStyle,
    titleSizeScale:
      raw.titleSizeScale !== undefined ? clampScale(raw.titleSizeScale, current.titleSizeScale) : current.titleSizeScale,
    artistSizeScale:
      raw.artistSizeScale !== undefined
        ? clampScale(raw.artistSizeScale, current.artistSizeScale)
        : current.artistSizeScale,
    textColor:
      raw.textColor !== undefined
        ? sanitizeHexColor(raw.textColor, current.textColor)
        : current.textColor,
    accentColor:
      raw.accentColor !== undefined
        ? sanitizeHexColor(raw.accentColor, current.accentColor)
        : current.accentColor,
    contrastMode: VALID_TYPO_CONTRAST.has(raw.contrastMode)
      ? raw.contrastMode
      : current.contrastMode,
    uppercase: raw.uppercase !== undefined ? Boolean(raw.uppercase) : current.uppercase,
  };
}

function buildArtistContextFromDna(workspaceId: string) {
  const ws = db.getWorkspaceById(workspaceId);
  const dna = db.getArtistDNA(workspaceId);
  const artistName = (
    dna?.artistIdentity ||
    dna?.preferences?.artistName ||
    dna?.preferences?.stageName ||
    ws?.name ||
    "Independent Artist"
  ).trim();

  const cd = dna?.preferences?.creativeDirection || {};
  const vi = getApprovedCreativeIdentity(dna);
  const imageryParts = [
    cd.preferredImagery || dna?.visualDirection || "",
    vi?.directionSummary || "",
    vi?.photographyTreatment ? `Photography: ${vi.photographyTreatment}` : "",
    ...(Array.isArray(vi?.imageryRules) ? vi.imageryRules : []),
    ...(Array.isArray(vi?.graphicElements) ? vi.graphicElements : []),
    ...(Array.isArray(vi?.compositionRules) ? vi.compositionRules : []),
    ...(Array.isArray(vi?.consistencyRules) ? vi.consistencyRules : []),
    vi?.colorPalette
      ? `Palette primary ${vi.colorPalette.primary}, accent ${vi.colorPalette.accent}, canvas ${vi.colorPalette.canvas}`
      : "",
    vi ? "Use as a flexible creative reference — preserve identity coherence while designing release-specific artwork." : "",
  ]
    .map((x) => String(x || "").trim())
    .filter(Boolean);

  return {
    artistName,
    genre: dna?.genre || "",
    subgenre: dna?.preferences?.subgenre || "",
    visualMood: vi?.visualMood || cd.visualMood || dna?.preferences?.visualPersonality || "",
    preferredImagery: imageryParts.join("; "),
    typographyCharacter: vi?.typographyDirection?.headingFont || cd.typographyCharacter || "",
    thingsToAvoid: Array.from(
      new Set([
        ...(Array.isArray(dna?.thingsToAvoid) ? dna.thingsToAvoid : []),
        ...(Array.isArray(vi?.avoidRules) ? vi.avoidRules : []),
      ])
    ),
  };
}

function buildWorkspaceArtistArtworkQuota(workspaceId: string) {
  const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
  const usage = db.getWorkspaceUsageMetrics(workspaceId);
  const artworkUsage = db.getArtistArtworkUsageMetrics(workspaceId);
  const config = getResolvedAdminArtworkConfig();
  const tier = entitlements?.effectiveTier || "free";
  const limits = entitlements?.limits || {
    storageMB: 2048,
    storageBytes: 2048 * 1024 * 1024,
    generations: 20,
    exports: 20,
    productionRequests: 3,
    revisions: 2,
  };
  return {
    planCode: entitlements?.effectivePlanCode || "artist_free",
    tier,
    generationsUsed: artworkUsage.generationsUsedThisCycle,
    generationsLimit: limits.generations,
    exportsUsed: artworkUsage.exportsUsedThisCycle,
    exportsLimit: limits.exports,
    storageBytesUsed: usage.storageBytesUsed,
    storageBytesLimit: limits.storageBytes,
    canUseProDirections: tier === "pro" || tier === "premier",
    canExport3000: true,
    dailyRequestsUsed: artworkUsage.generationsToday,
    dailyThrottleLimit: Math.max(1, Number(config.dailyThrottlePerWorkspace || 40)),
  };
}

function presentArtworkProjectForAdmin(
  project: ArtistArtworkProjectRecord,
  workspaceId: string
) {
  return {
    id: project.id,
    workspaceId: project.workspaceId,
    releaseId: project.releaseId,
    title: project.title,
    visualDirectionId: project.visualDirectionId,
    aspectRatio: project.aspectRatio,
    status: project.status,
    brief: project.brief,
    typography: project.typography,
    references: (project.references || []).map((ref) => ({
      id: ref.id,
      fileName: ref.fileName,
      mimeType: ref.mimeType,
      width: ref.width,
      height: ref.height,
      sizeBytes: ref.sizeBytes,
      sha256: ref.sha256,
      purpose: ref.purpose,
      likenessConsentGranted: ref.likenessConsentGranted,
      consentTimestamp: ref.consentTimestamp,
      uploadedAt: ref.uploadedAt,
      fileUrl: `/api/admin/artwork-studio/workspaces/${encodeURIComponent(
        workspaceId
      )}/projects/${encodeURIComponent(project.id)}/references/${encodeURIComponent(
        ref.id
      )}/file`,
    })),
    revisions: (project.revisions || []).map((rev) => ({
      id: rev.id,
      versionNumber: rev.versionNumber,
      parentRevisionId: rev.parentRevisionId,
      directionId: rev.directionId,
      directionName: rev.directionName,
      structuredSpecSummary: rev.structuredSpecSummary,
      providerId: rev.providerId,
      model: rev.model,
      generationMode: rev.generationMode,
      referenceIdsUsed: rev.referenceIdsUsed,
      mimeType: rev.mimeType,
      format: rev.format,
      width: rev.width,
      height: rev.height,
      sizeBytes: rev.sizeBytes,
      sha256: rev.sha256,
      fileUrl: `/api/admin/artwork-studio/projects/${encodeURIComponent(
        project.id
      )}/revisions/${encodeURIComponent(rev.id)}/file`,
      revisionNotes: rev.revisionNotes,
      adjustments: rev.adjustments,
      moderationStatus: rev.moderationStatus,
      moderationNote: rev.moderationNote,
      createdAt: rev.createdAt,
      createdBy: rev.createdBy,
    })),
    activeRevisionId: project.activeRevisionId,
    approvedRevisionId: project.approvedRevisionId,
    generationJob: project.generationJob,
    savedAssetIds: project.savedAssetIds || [],
    releaseCoverAppliedAt: project.releaseCoverAppliedAt,
    exportHistory: project.exportHistory || [],
    createdBy: project.createdBy,
    updatedBy: project.updatedBy,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}
const presentArtworkProjectForMember = presentArtworkProjectForAdmin;

function findBlockedTermMatch(texts: Array<string | undefined>, blockedTerms: string[]): string | null {
  if (!blockedTerms || blockedTerms.length === 0) return null;
  const hay = texts.filter(Boolean).join(" ").toLowerCase();
  for (const term of blockedTerms) {
    const clean = String(term || "").trim().toLowerCase();
    if (!clean) continue;
    if (hay.includes(clean)) return clean;
  }
  return null;
}

function normalizeStringArray(input: unknown, maxItems = 12, maxLen = 80): string[] {
  if (!Array.isArray(input)) {
    if (typeof input === "string") {
      return input
        .split(/[\n,;]+/)
        .map((s) => s.trim().slice(0, maxLen))
        .filter(Boolean)
        .slice(0, maxItems);
    }
    return [];
  }
  return input
    .map((s) => String(s || "").trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function parseImagePayloadBuffer(req: Request): {
  ok: true;
  buffer: Buffer;
  fileName: string;
  declaredMime: string;
} | { ok: false; error: string } {
  const body = req.body;
  if (Buffer.isBuffer(body)) {
    const rawHeaderName = Array.isArray(req.headers["x-file-name"])
      ? req.headers["x-file-name"][0]
      : req.headers["x-file-name"];
    return {
      ok: true,
      buffer: body,
      fileName: String(rawHeaderName || "reference-image").slice(0, 160),
      declaredMime: String(req.headers["content-type"] || ""),
    };
  }
  if (body && typeof body === "object" && typeof body.dataUrl === "string") {
    const m = body.dataUrl.trim().match(/^data:([^;,]+);base64,(.*)$/is);
    if (!m) {
      return {
        ok: false,
        error: "Invalid image dataUrl encoding. Upload a PNG, JPEG, or WEBP file.",
      };
    }
    const declaredMime = normalizeDeclaredImageMime(m[1]);
    if (declaredMime.includes("svg")) {
      return {
        ok: false,
        error: "SVG image files are not allowed for artwork references.",
      };
    }
    const decoded = validateStrictBase64Payload(m[2], MAX_REFERENCE_IMAGE_BYTES);
    if (decoded.ok === false) {
      return { ok: false, error: decoded.error };
    }
    return {
      ok: true,
      buffer: decoded.buffer,
      fileName: String(body.fileName || "reference-image").slice(0, 160),
      declaredMime,
    };
  }
  return { ok: false, error: "An image dataUrl payload is required." };
}

export function registerArtistArtworkRoutes(
  apiRouter: Router,
  deps: ArtistArtworkRouteDeps
) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    requireAdmin,
    aiRateLimit,
    canEditWorkspaceContent,
    canDeleteWorkspaceContent,
    validateBoundedString,
  } = deps;

  // =========================================================================
  // ARTIST-FACING WORKSPACE ARTWORK STUDIO BLOCK (ADMIN-ONLY IN PHASE 2)
  // =========================================================================

  apiRouter.all(
    "/workspaces/:workspaceId/artist-artwork*",
    requireAuth,
    (_req: Request, res: Response) => {
      return res.status(403).json({
        error: "Forbidden: Internal Artwork Studio is restricted to authorized KeedoHub production admins.",
        code: "ARTWORK_STUDIO_ADMIN_ONLY",
      });
    }
  );

  // =========================================================================
  // ADMIN MASTER CREATIVE CATALOG & WORKSPACE PRODUCTION DIRECTORY
  // =========================================================================

  apiRouter.get(
    "/admin/artwork-studio/catalog",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: Request, res: Response) => {
      const directions = getAllResolvedDirections();
      const catalogTemplates = resolveArtistCreativeCatalog(
        db.getPlatformSettings()?.artistCreativeCatalog
      );
      res.json({
        success: true,
        directions,
        catalogTemplates,
      });
    }
  );

  apiRouter.put(
    "/admin/artwork-studio/catalog/:itemId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const itemId = String(req.params.itemId || "").trim();
      const catalog = resolveArtistCreativeCatalog(
        db.getPlatformSettings()?.artistCreativeCatalog
      );
      const existing = catalog.find((c) => c.id === itemId);
      if (!existing) {
        return res.status(404).json({ error: "Creative catalog product not found" });
      }
      const body = req.body || {};
      const nextItem = {
        ...existing,
        ...(typeof body.published === "boolean" ? { published: body.published } : {}),
        ...(body.tierAccess === "free" || body.tierAccess === "pro"
          ? { tierAccess: body.tierAccess }
          : {}),
        ...(typeof body.title === "string" && body.title.trim()
          ? { title: body.title.trim().slice(0, 140) }
          : {}),
        ...(typeof body.description === "string" && body.description.trim()
          ? { description: body.description.trim().slice(0, 500) }
          : {}),
        ...(typeof body.estimatedTurnaround === "string" && body.estimatedTurnaround.trim()
          ? { estimatedTurnaround: body.estimatedTurnaround.trim().slice(0, 60) }
          : {}),
        ...(typeof body.deliverableFormat === "string" && body.deliverableFormat.trim()
          ? { deliverableFormat: body.deliverableFormat.trim().slice(0, 160) }
          : {}),
      };
      const nextCatalog = catalog.map((c) => (c.id === itemId ? nextItem : c));
      db.updatePlatformSettings({
        artistCreativeCatalog: nextCatalog,
        updatedBy: req.user!.email,
      });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "ARTIST_CATALOG_PRODUCT_UPDATED",
        targetType: "system",
        targetId: nextItem.id,
        targetName: nextItem.title,
        details: { published: nextItem.published, tierAccess: nextItem.tierAccess },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({
        success: true,
        item: nextItem,
        catalogTemplates: nextCatalog,
      });
    }
  );

  apiRouter.get(
    "/admin/artwork-studio/workspaces",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: Request, res: Response) => {
      const allProjects = db.getAllArtistArtworkProjects();
      const artistWorkspaces = db
        .getAllWorkspaces()
        .filter((w) => w.identityType === "artist")
        .map((w) => {
          const dna = db.getArtistDNA(w.id);
          const entitlements = db.getWorkspaceEntitlements(w.id, false);
          const evergreenAccess = db.getWorkspaceEvergreenAccess(w.id);
          const releases = db
            .getReleases(w.id)
            .filter((r) => !r.archived && r.status !== "cancelled")
            .map((r) => ({
              id: r.id,
              title: r.title,
              releaseType: r.releaseType,
              releaseDate: r.releaseDate,
              status: r.status,
              coverUrl: r.coverUrl,
            }));
          const wsProjects = allProjects.filter((p) => p.workspaceId === w.id && p.status !== "archived");
          return {
            id: w.id,
            name: w.name,
            artistName: dna?.artistName || dna?.artistIdentity || w.name,
            genre: dna?.genre || "",
            effectiveTier: entitlements?.effectiveTier || "free",
            evergreenAccess,
            releaseCount: releases.length,
            projectCount: wsProjects.length,
            releases,
          };
        });
      res.json({ success: true, workspaces: artistWorkspaces });
    }
  );

  const handleUpdateContentStudioAccess = async (req: any, res: Response) => {
    if (!isFullSystemAdmin(req.user?.systemRole)) {
      return res.status(403).json({ error: "Forbidden: Admin privileges required" });
    }
    const workspaceId = String(req.params.workspaceId || "").trim();
    const ws = db.getWorkspaceById(workspaceId);
    if (!ws) {
      return res.status(404).json({ error: "Workspace not found" });
    }
    if (ws.identityType !== "artist") {
      return res.status(400).json({ error: "Artist Content Studio applies to Artist workspaces only." });
    }
    const body = req.body || {};
    const catalog = resolveArtistCreativeCatalog(db.getPlatformSettings()?.artistCreativeCatalog);
    const validIds = new Set(catalog.map((c) => c.id));
    const filterValidIds = (arr: unknown): string[] | undefined => {
      if (!Array.isArray(arr)) return undefined;
      return Array.from(
        new Set(
          arr
            .map((v) => (typeof v === "string" ? v.trim() : ""))
            .filter((id) => Boolean(id) && validIds.has(id))
        )
      );
    };

    const prevAccess = db.getWorkspaceEvergreenAccess(workspaceId);
    const patch = {
      ...(typeof body.engineApproved === "boolean" ? { engineApproved: body.engineApproved } : {}),
      ...(Array.isArray(body.approvedProductIds)
        ? { approvedProductIds: filterValidIds(body.approvedProductIds) || [] }
        : {}),
      ...(Array.isArray(body.revokedProductIds)
        ? { revokedProductIds: filterValidIds(body.revokedProductIds) || [] }
        : {}),
      ...(typeof body.notes === "string" ? { notes: body.notes.trim().slice(0, 500) } : {}),
    };
    const updated = db.updateWorkspaceEvergreenAccess(
      workspaceId,
      patch,
      req.user!.email
    );
    try {
      await db.flushPersistence();
    } catch (err: any) {
      return res.status(503).json({
        error: "Failed to persist Artist Content Studio access change.",
        code: "PERSISTENCE_WRITE_FAILED",
      });
    }
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "CONTENT_STUDIO_ACCESS_UPDATED",
      targetType: "workspace",
      targetId: ws.id,
      targetName: ws.name,
      details: {
        previous: normalizeEvergreenAccess(prevAccess),
        next: updated.evergreenAccess,
      },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    return res.json({
      success: true,
      workspaceId: ws.id,
      contentStudioAccess: updated.evergreenAccess,
      evergreenAccess: updated.evergreenAccess,
    });
  };

  apiRouter.put(
    "/admin/artwork-studio/workspaces/:workspaceId/content-studio-access",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    handleUpdateContentStudioAccess
  );

  // Legacy route alias kept for backward compatibility
  apiRouter.put(
    "/admin/artwork-studio/workspaces/:workspaceId/evergreen-access",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    handleUpdateContentStudioAccess
  );

  // =========================================================================
  // ADMIN WORKSPACE ARTWORK PRODUCTION ROUTES
  // =========================================================================

  apiRouter.get(
    "/admin/artwork-studio/workspaces/:workspaceId/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: any, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });
      const config = getResolvedAdminArtworkConfig();
      const provider = getActiveArtworkProvider();
      const capabilities = provider.getCapabilities(config.preferredModel);
      const directions = getAllResolvedDirections().filter((d) => d.enabled);
      const quota = buildWorkspaceArtistArtworkQuota(workspaceId);
      const projects = db
        .getArtistArtworkProjects(workspaceId)
        .filter((p) => p.status !== "archived")
        .map((p) => presentArtworkProjectForAdmin(p, workspaceId));
      const artistContextDefaults = buildArtistContextFromDna(workspaceId);
      const releases = db
        .getReleases(workspaceId)
        .filter((r) => r.status !== "cancelled")
        .map((r) => ({
          id: r.id,
          title: r.title,
          type: r.releaseType,
          genre: r.genre,
          releaseDate: r.releaseDate,
          coverUrl: r.coverUrl,
          coverStatus: r.coverUrl ? (r.coverMetadata?.meetsSquareMaster ? "approved" : "uploaded") : "missing",
          songStory: r.songStory || r.narrative || "",
          status: r.status,
        }));

      res.json({
        enabled: config.enabled,
        allowReferenceUpload: config.allowReferenceUpload,
        allowFreeTierGeneration: config.allowFreeTierGeneration,
        maxRefUploadsPerProject: config.maxRefUploadsPerProject,
        capabilities,
        directions,
        quota,
        projects,
        artistContextDefaults,
        releases,
      });
    }
  );

  apiRouter.post(
    "/admin/artwork-studio/workspaces/:workspaceId/projects",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });

      const body = req.body || {};
      const defaults = buildArtistContextFromDna(workspaceId);
      const releases = db.getReleases(workspaceId);

      let linkedRelease = undefined as ReturnType<typeof db.getReleases>[number] | undefined;
      if (typeof body.releaseId === "string" && body.releaseId.trim()) {
        linkedRelease = releases.find((r) => r.id === body.releaseId.trim());
        if (!linkedRelease) {
          return res
            .status(404)
            .json({ error: "Linked release not found in this workspace" });
        }
        if (linkedRelease.status === "cancelled") {
          return res
            .status(409)
            .json({ error: "Cannot attach a cancelled artwork release to a new project" });
        }
      }

      const directions = getAllResolvedCoverAndIdentityDirections().filter((d) => d.enabled);
      const requestedDirId = String(body.visualDirectionId || "").trim();
      const direction =
        directions.find((d) => d.id === requestedDirId) || directions[0];
      if (!direction) {
        return res
          .status(400)
          .json({ error: "No enabled visual artwork direction is available" });
      }

      const titleCheck = validateBoundedString(
        body.title || body.brief?.projectTitle || linkedRelease?.title || "Untitled Cover Concept",
        "Project title",
        { required: true, maxLength: 140 }
      );
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });

      const aspectRatio: ArtworkAspectRatio = VALID_ASPECT_RATIOS.has(body.aspectRatio)
        ? body.aspectRatio
        : "1:1";

      const rawBrief = body.brief && typeof body.brief === "object" ? body.brief : {};
      const artistName = String(rawBrief.artistName || defaults.artistName || "").trim().slice(0, 120);
      const concept = String(
        rawBrief.concept || linkedRelease?.songStory || linkedRelease?.narrative || ""
      )
        .trim()
        .slice(0, 1600);
      const rawPurpose = String(rawBrief.artworkPurpose || body.artworkPurpose || "cover_artwork").trim();
      const artworkPurpose = VALID_ARTWORK_PURPOSES.has(rawPurpose as any)
        ? (rawPurpose as "cover_artwork" | "artist_visual" | "promotional_artwork")
        : "cover_artwork";

      const brief = {
        artworkPurpose,
        colorPaletteId: rawBrief.colorPaletteId
          ? String(rawBrief.colorPaletteId).trim().slice(0, 80)
          : undefined,
        projectTitle: String(rawBrief.projectTitle || titleCheck.value).trim().slice(0, 140),
        artistName,
        genre: String(rawBrief.genre || linkedRelease?.genre || defaults.genre || "")
          .trim()
          .slice(0, 100),
        mood: String(rawBrief.mood || defaults.visualMood || "").trim().slice(0, 200),
        concept,
        characterSubject: String(rawBrief.characterSubject || "").trim().slice(0, 500),
        environmentMood: String(rawBrief.environmentMood || "").trim().slice(0, 500),
        colorFocus: String(rawBrief.colorFocus || "").trim().slice(0, 240),
        symbolism: String(rawBrief.symbolism || "").trim().slice(0, 500),
        customStyleNotes: String(rawBrief.customStyleNotes || "").trim().slice(0, 500),
        avoidList: normalizeStringArray(
          rawBrief.avoidList !== undefined ? rawBrief.avoidList : defaults.thingsToAvoid
        ),
        allowLikenessReference: Boolean(rawBrief.allowLikenessReference),
      };

      const typography = sanitizeTypographyPatch(
        body.typography,
        buildDefaultTypography({
          artistName,
          releaseTitle: brief.projectTitle,
          fontStyle: direction.typographyPairing as ArtworkTypographyFontStyle,
        })
      );

      const initialStatus = requestedDirId ? "direction" : "brief";

      const created = db.createArtistArtworkProject({
        workspaceId,
        releaseId: linkedRelease?.id,
        title: titleCheck.value,
        visualDirectionId: direction.id,
        aspectRatio,
        status: initialStatus,
        brief,
        typography,
        references: [],
        revisions: [],
        generationJob: { status: "idle" },
        savedAssetIds: [],
        exportHistory: [],
        createdBy: req.user!.id,
        updatedBy: req.user!.id,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "CREATE_ARTIST_ARTWORK_PROJECT",
        "artist_artwork_project",
        created.id,
        `Created artwork studio project '${created.title}' (${direction.name})`
      );

      res.status(201).json({
        project: presentArtworkProjectForMember(created, workspaceId),
        quota: buildWorkspaceArtistArtworkQuota(workspaceId),
      });
    }
  );

  apiRouter.get(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) {
        return res.status(404).json({ error: "Artwork project not found" });
      }
      res.json({
        project: presentArtworkProjectForAdmin(project, workspaceId),
        quota: buildWorkspaceArtistArtworkQuota(workspaceId),
      });
    }
  );

  apiRouter.put(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;
      const existing = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!existing) {
        return res.status(404).json({ error: "Artwork project not found" });
      }
      if (existing.generationJob?.status === "generating") {
        return res.status(409).json({
          error: "Artwork is currently in development. Wait or cancel before modifying the project.",
        });
      }

      const body = req.body || {};
      const patch: Partial<ArtistArtworkProjectRecord> = {
        updatedBy: req.user!.id,
      };

      if (body.title !== undefined) {
        const titleCheck = validateBoundedString(body.title, "Project title", {
          required: true,
          maxLength: 140,
        });
        if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
        patch.title = titleCheck.value;
      }

      if (body.releaseId !== undefined) {
        if (!body.releaseId) {
          patch.releaseId = undefined;
        } else {
          const rel = db.getReleases(workspaceId).find((r) => r.id === String(body.releaseId));
          if (!rel) {
            return res.status(404).json({ error: "Referenced release not found in workspace" });
          }
          if (rel.status === "cancelled") {
            return res.status(409).json({ error: "Cannot link a cancelled release" });
          }
          patch.releaseId = rel.id;
        }
      }

      if (body.visualDirectionId !== undefined) {
        const dir = getAllResolvedCoverAndIdentityDirections().find(
          (d) => d.id === String(body.visualDirectionId) && d.enabled
        );
        if (!dir) {
          return res.status(400).json({ error: "Selected visual direction does not exist or is disabled" });
        }
        patch.visualDirectionId = dir.id;
      }

      if (body.aspectRatio !== undefined) {
        if (!VALID_ASPECT_RATIOS.has(body.aspectRatio)) {
          return res.status(400).json({ error: "Unsupported aspect ratio" });
        }
        patch.aspectRatio = body.aspectRatio;
      }

      if (body.brief && typeof body.brief === "object") {
        const b = body.brief;
        const nextPurpose =
          b.artworkPurpose !== undefined && VALID_ARTWORK_PURPOSES.has(b.artworkPurpose)
            ? b.artworkPurpose
            : existing.brief.artworkPurpose || "cover_artwork";
        patch.brief = {
          artworkPurpose: nextPurpose,
          colorPaletteId:
            b.colorPaletteId !== undefined
              ? String(b.colorPaletteId || "").trim().slice(0, 80) || undefined
              : existing.brief.colorPaletteId,
          projectTitle:
            b.projectTitle !== undefined
              ? String(b.projectTitle || "").trim().slice(0, 140)
              : existing.brief.projectTitle,
          artistName:
            b.artistName !== undefined
              ? String(b.artistName || "").trim().slice(0, 120)
              : existing.brief.artistName,
          genre:
            b.genre !== undefined
              ? String(b.genre || "").trim().slice(0, 100)
              : existing.brief.genre,
          mood:
            b.mood !== undefined
              ? String(b.mood || "").trim().slice(0, 200)
              : existing.brief.mood,
          concept:
            b.concept !== undefined
              ? String(b.concept || "").trim().slice(0, 1600)
              : existing.brief.concept,
          characterSubject:
            b.characterSubject !== undefined
              ? String(b.characterSubject || "").trim().slice(0, 500)
              : existing.brief.characterSubject,
          environmentMood:
            b.environmentMood !== undefined
              ? String(b.environmentMood || "").trim().slice(0, 500)
              : existing.brief.environmentMood,
          colorFocus:
            b.colorFocus !== undefined
              ? String(b.colorFocus || "").trim().slice(0, 240)
              : existing.brief.colorFocus,
          symbolism:
            b.symbolism !== undefined
              ? String(b.symbolism || "").trim().slice(0, 500)
              : existing.brief.symbolism,
          customStyleNotes:
            b.customStyleNotes !== undefined
              ? String(b.customStyleNotes || "").trim().slice(0, 500)
              : existing.brief.customStyleNotes,
          avoidList:
            b.avoidList !== undefined
              ? normalizeStringArray(b.avoidList)
              : existing.brief.avoidList,
          allowLikenessReference:
            b.allowLikenessReference !== undefined
              ? Boolean(b.allowLikenessReference)
              : existing.brief.allowLikenessReference,
        };
      }

      if (body.typography && typeof body.typography === "object") {
        patch.typography = sanitizeTypographyPatch(body.typography, existing.typography);
      }

      if (body.activeRevisionId !== undefined) {
        const rev = (existing.revisions || []).find((r) => r.id === body.activeRevisionId);
        if (!rev) {
          return res.status(404).json({ error: "Selected revision not found in this project" });
        }
        patch.activeRevisionId = rev.id;
        if (existing.status === "concept_review") {
          patch.status = "refinement";
        }
      }

      if (body.status !== undefined) {
        const next = String(body.status);
        const allowedManualStatuses = new Set([
          "brief",
          "direction",
          "concept_review",
          "refinement",
          "archived",
        ]);
        if (!allowedManualStatuses.has(next)) {
          return res.status(400).json({ error: `Status '${next}' cannot be set manually` });
        }
        patch.status = next as ArtistArtworkProjectRecord["status"];
      } else if (existing.status === "brief" && (patch.visualDirectionId || body.visualDirectionId)) {
        patch.status = "direction";
      }

      const updated = db.updateArtistArtworkProject(projectId, workspaceId, patch);
      res.json({
        project: presentArtworkProjectForMember(updated!, workspaceId),
        quota: buildWorkspaceArtistArtworkQuota(workspaceId),
      });
    }
  );

  apiRouter.delete(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;
      const existing = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!existing) {
        return res.status(404).json({ error: "Artwork project not found" });
      }

      const activeCtrl = activeGenerationControllers.get(projectId);
      if (activeCtrl) {
        activeCtrl.abort();
        activeGenerationControllers.delete(projectId);
      }

      const archiveOnly =
        req.query?.archiveOnly === "true" ||
        req.body?.archiveOnly === true ||
        existing.status === "approved" ||
        existing.status === "exported";

      if (archiveOnly && req.query?.forceDelete !== "true") {
        const archived = db.updateArtistArtworkProject(projectId, workspaceId, {
          status: "archived",
          updatedBy: req.user!.id,
        });
        return res.json({
          success: true,
          archived: true,
          project: archived ? presentArtworkProjectForMember(archived, workspaceId) : null,
        });
      }

      // Clean up private disk files (publicly saved Library assets & Release covers stay intact)
      for (const ref of existing.references || []) {
        deletePrivateArtworkFile(ref.storageKey);
      }
      for (const rev of existing.revisions || []) {
        deletePrivateArtworkFile(rev.storageKey);
      }

      db.deleteArtistArtworkProject(projectId, workspaceId);
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "DELETE_ARTIST_ARTWORK_PROJECT",
        "artist_artwork_project",
        projectId,
        `Deleted artwork project '${existing.title}'`
      );
      res.json({ success: true, archived: false });
    }
  );

  // ---- Private Visual Reference Uploads & Authorized Streaming ----

  apiRouter.post(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/references",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;

      const config = getResolvedAdminArtworkConfig();
      if (!config.allowReferenceUpload) {
        return res
          .status(403)
          .json({ error: "Visual reference uploads are disabled by workspace administration" });
      }

      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) {
        return res.status(404).json({ error: "Artwork project not found" });
      }

      const maxRefs = Math.max(1, Math.min(8, Number(config.maxRefUploadsPerProject || 4)));
      if ((project.references || []).length >= maxRefs) {
        return res.status(400).json({
          error: `Maximum of ${maxRefs} reference images per artwork project reached. Remove an existing reference to upload another.`,
        });
      }

      const purposeRaw = String(req.body?.purpose || "style").trim();
      const purpose = VALID_REF_PURPOSES.has(purposeRaw)
        ? (purposeRaw as ArtistArtworkReferenceRecord["purpose"])
        : "style";
      const likenessConsentGranted = Boolean(req.body?.likenessConsentGranted);
      if (purpose === "likeness" && !likenessConsentGranted) {
        return res.status(400).json({
          error:
            "Likeness reference uploads require explicit likenessConsentGranted confirmation that you have rights to use the subject's likeness.",
          code: "LIKENESS_CONSENT_REQUIRED",
        });
      }

      const parsed = parseImagePayloadBuffer(req);
      if ("error" in parsed) {
        return res.status(400).json({ error: parsed.error });
      }

      const maxRefBytes = MAX_REFERENCE_IMAGE_BYTES;
      const inspected = inspectCoverImageBuffer(parsed.buffer, {
        declaredMime: parsed.declaredMime,
        maxBytes: maxRefBytes,
      });
      if (
        !inspected.ok ||
        !inspected.ext ||
        !inspected.mimeType ||
        !inspected.width ||
        !inspected.height
      ) {
        return res.status(400).json({
          error: inspected.technicalErrors[0] || "Invalid visual reference image.",
          code: "INVALID_REFERENCE_IMAGE",
        });
      }

      const stored = storePrivateArtworkBuffer({
        workspaceId,
        projectId,
        kind: "ref",
        ext: inspected.ext,
        buffer: parsed.buffer,
      });

      const refRecord: ArtistArtworkReferenceRecord = {
        id: "aar_" + crypto.randomUUID().substring(0, 10),
        fileName: parsed.fileName,
        mimeType: inspected.mimeType,
        width: inspected.width,
        height: inspected.height,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
        storageKey: stored.storageKey,
        purpose,
        likenessConsentGranted: purpose === "likeness" ? true : likenessConsentGranted,
        consentTimestamp: likenessConsentGranted ? new Date().toISOString() : undefined,
        uploadedAt: new Date().toISOString(),
      };

      const updated = db.updateArtistArtworkProject(projectId, workspaceId, (cur) => ({
        references: [...(cur.references || []), refRecord],
        brief: {
          ...cur.brief,
          allowLikenessReference:
            purpose === "likeness" ? true : cur.brief.allowLikenessReference,
        },
        updatedBy: req.user!.id,
      }));

      res.status(201).json({
        project: presentArtworkProjectForMember(updated!, workspaceId),
        reference: presentArtworkProjectForMember(updated!, workspaceId).references.find(
          (r) => r.id === refRecord.id
        ),
      });
    }
  );

  apiRouter.get(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/references/:refId/file",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId, refId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });
      const ref = (project.references || []).find((r) => r.id === refId);
      if (!ref) return res.status(404).json({ error: "Reference image not found" });

      const buf = readPrivateArtworkBuffer(ref.storageKey);
      if (!buf) return res.status(404).json({ error: "Reference image file missing" });

      res.setHeader("Content-Type", ref.mimeType || "image/png");
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      return res.send(buf);
    }
  );

  apiRouter.delete(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/references/:refId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId, refId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });
      const ref = (project.references || []).find((r) => r.id === refId);
      if (!ref) return res.status(404).json({ error: "Reference image not found" });

      deletePrivateArtworkFile(ref.storageKey);
      const updated = db.updateArtistArtworkProject(projectId, workspaceId, (cur) => ({
        references: (cur.references || []).filter((r) => r.id !== refId),
        updatedBy: req.user!.id,
      }));
      res.json({
        success: true,
        project: presentArtworkProjectForAdmin(updated!, workspaceId),
      });
    }
  );

  // ---- Artwork Generation, Refinement, Cancellation & Private Revision Streaming ----

  apiRouter.post(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/generate",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    aiRateLimit,
    async (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;

      const config = getResolvedAdminArtworkConfig();
      if (!config.enabled) {
        return res.status(503).json({
          error: "KeedoHub Artwork Studio is currently paused by platform administration.",
          code: "STUDIO_DISABLED",
        });
      }

      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) {
        return res.status(404).json({ error: "Artwork project not found" });
      }
      if (project.generationJob?.status === "generating" || activeGenerationControllers.has(projectId)) {
        return res.status(409).json({
          error: "Artwork is already in development for this project.",
          code: "GENERATION_IN_PROGRESS",
        });
      }

      const quota = buildWorkspaceArtistArtworkQuota(workspaceId);
      if (quota.tier === "free" && !config.allowFreeTierGeneration) {
        return res.status(403).json({
          error: "Instant artwork development requires an Artist Pro or Premier membership.",
          code: "PRO_TIER_REQUIRED",
        });
      }

      if (quota.generationsUsed >= quota.generationsLimit) {
        return res.status(403).json({
          error: `Monthly artwork creation allowance reached (${quota.generationsUsed}/${quota.generationsLimit}). Upgrade to Artist Pro or commission bespoke artwork through KeedoHub Studio.`,
          code: "GENERATION_QUOTA_EXCEEDED",
          quota,
        });
      }

      if (quota.dailyRequestsUsed >= quota.dailyThrottleLimit) {
        return res.status(429).json({
          error: `Daily studio creation limit reached (${quota.dailyRequestsUsed}/${quota.dailyThrottleLimit}). Please retry tomorrow or commission bespoke Studio production.`,
          code: "DAILY_THROTTLE_EXCEEDED",
          quota,
        });
      }

      const body = req.body || {};
      const requestedDirId = String(body.visualDirectionId || project.visualDirectionId || "").trim();
      const direction = getAllResolvedCoverAndIdentityDirections().find(
        (d) => d.id === requestedDirId && d.enabled
      );
      if (!direction) {
        return res.status(400).json({ error: "Selected creative direction is missing or disabled" });
      }
      if (direction.tierAccess === "pro" && !quota.canUseProDirections) {
        return res.status(403).json({
          error: `The "${direction.name}" creative direction requires Artist Pro.`,
          code: "PRO_DIRECTION_REQUIRED",
        });
      }

      const conceptText = String(body.concept ?? project.brief?.concept ?? "").trim().slice(0, 1600);
      const effectivePurpose = VALID_ARTWORK_PURPOSES.has(body.artworkPurpose)
        ? (body.artworkPurpose as "cover_artwork" | "artist_visual" | "promotional_artwork")
        : project.brief?.artworkPurpose || "cover_artwork";
      const effectiveMood = String(body.mood ?? project.brief?.mood ?? "").trim().slice(0, 200);
      const effectiveColorFocus = String(body.colorFocus ?? project.brief?.colorFocus ?? "").trim().slice(0, 240);
      const effectiveColorPaletteId =
        body.colorPaletteId !== undefined
          ? String(body.colorPaletteId || "").trim().slice(0, 80) || undefined
          : project.brief?.colorPaletteId;

      const adjustments = body.adjustments && typeof body.adjustments === "object" ? body.adjustments : {};
      const revisionNotes = typeof body.revisionNotes === "string" ? body.revisionNotes.trim().slice(0, 600) : "";
      const matchedBlocked = findBlockedTermMatch(
        [
          project.title,
          conceptText,
          effectiveMood,
          project.brief?.characterSubject,
          project.brief?.environmentMood,
          project.brief?.symbolism,
          revisionNotes,
          adjustments.sceneChange,
          adjustments.characterChange,
          adjustments.addRemoveElements,
        ],
        config.blockedTerms
      );
      if (matchedBlocked) {
        return res.status(400).json({
          error: `Creative brief contains a restricted studio term ("${matchedBlocked}"). Please revise your wording before developing artwork.`,
          code: "BLOCKED_TERM",
        });
      }

      const parentRevisionId =
        typeof body.parentRevisionId === "string" && body.parentRevisionId.trim()
          ? body.parentRevisionId.trim()
          : undefined;
      const parentRevision = parentRevisionId
        ? (project.revisions || []).find((r) => r.id === parentRevisionId)
        : undefined;
      if (parentRevisionId && !parentRevision) {
        return res.status(404).json({ error: "Parent revision for refinement was not found" });
      }

      const artistContext = buildArtistContextFromDna(workspaceId);
      const linkedRelease = project.releaseId
        ? db.getReleases(workspaceId).find((r) => r.id === project.releaseId)
        : undefined;

      // Gather eligible reference images (only consented likeness refs + non-likeness refs + parent revision when refining)
      const provider = getActiveArtworkProvider();
      const capabilities = provider.getCapabilities(config.preferredModel);
      const referenceImages: Array<{ mimeType: string; buffer: Buffer; purpose: string }> = [];
      const referenceIdsUsed: string[] = [];

      if (parentRevision) {
        const parentBuf = readPrivateArtworkBuffer(parentRevision.storageKey);
        if (parentBuf) {
          referenceImages.push({
            mimeType: parentRevision.mimeType,
            buffer: parentBuf,
            purpose: "parent_revision",
          });
          referenceIdsUsed.push(parentRevision.id);
        }
      }

      const maxRefs = Math.max(0, capabilities.maxReferenceImages - referenceImages.length);
      for (const ref of project.references || []) {
        if (referenceImages.length >= capabilities.maxReferenceImages) break;
        if (ref.purpose === "likeness" && !ref.likenessConsentGranted) continue;
        const buf = readPrivateArtworkBuffer(ref.storageKey);
        if (buf && referenceImages.length < capabilities.maxReferenceImages && maxRefs > 0) {
          referenceImages.push({
            mimeType: ref.mimeType,
            buffer: buf,
            purpose: ref.purpose,
          });
          referenceIdsUsed.push(ref.id);
        }
      }

      const aspectRatio: ArtworkAspectRatio = VALID_ASPECT_RATIOS.has(body.aspectRatio)
        ? body.aspectRatio
        : project.aspectRatio || "1:1";

      const spec = compileIllustratedArtworkSpec({
        direction,
        artistContext,
        releaseContext: linkedRelease
          ? {
              releaseId: linkedRelease.id,
              releaseTitle: linkedRelease.title,
              releaseType: linkedRelease.releaseType,
              songStory: linkedRelease.songStory || linkedRelease.narrative,
            }
          : null,
        brief: {
          ...project.brief,
          artworkPurpose: effectivePurpose,
          mood: effectiveMood,
          colorFocus: effectiveColorFocus,
          colorPaletteId: effectiveColorPaletteId,
          concept: conceptText,
          aspectRatio,
          reserveTypographyZone: !project.typography?.cleanTextFree,
          typographyPosition: project.typography?.position,
        },
        revision: parentRevision
          ? {
              isRevision: true,
              parentRevisionNumber: parentRevision.versionNumber,
              paletteShift: adjustments.paletteShift,
              sceneChange: adjustments.sceneChange,
              characterChange: adjustments.characterChange,
              compositionChange: adjustments.compositionChange,
              lightingChange: adjustments.lightingChange,
              addRemoveElements: adjustments.addRemoveElements,
              revisionNotes,
            }
          : null,
        blockedTerms: config.blockedTerms,
        hasReferenceImages: referenceImages.length > 0,
      });

      const previousStatus = project.status;
      const requestId = "gen_" + crypto.randomUUID().substring(0, 10);
      const startedAt = new Date().toISOString();
      const controller = new AbortController();
      activeGenerationControllers.set(projectId, controller);

      db.updateArtistArtworkProject(projectId, workspaceId, {
        visualDirectionId: direction.id,
        aspectRatio,
        status: "generating",
        brief: {
          ...project.brief,
          artworkPurpose: effectivePurpose,
          mood: effectiveMood,
          colorFocus: effectiveColorFocus,
          colorPaletteId: effectiveColorPaletteId,
          concept: conceptText,
        },
        generationJob: {
          status: "generating",
          requestId,
          startedAt,
          providerId: capabilities.providerId,
          model: capabilities.model,
        },
        updatedBy: req.user!.id,
      });

      try {
        const result = await provider.generate({
          prompt: spec.providerPrompt,
          aspectRatio,
          modelOverride: config.preferredModel,
          referenceImages,
          signal: controller.signal,
        });

        activeGenerationControllers.delete(projectId);

        if ("error" in result) {
          const restoredStatus =
            (project.revisions || []).length > 0
              ? previousStatus === "generating"
                ? "refinement"
                : previousStatus
              : "direction";
          const jobStatus = result.code === "CANCELLED" ? "cancelled" : "failed";

          db.updateArtistArtworkProject(projectId, workspaceId, {
            status: restoredStatus,
            generationJob: {
              status: jobStatus,
              requestId,
              startedAt,
              finishedAt: new Date().toISOString(),
              errorMessage: result.error,
              errorCode: result.code,
              providerId: capabilities.providerId,
              model: capabilities.model,
            },
            updatedBy: req.user!.id,
          });

          // Log failure honestly without consuming generation quota
          db.recordArtistArtworkUsage({
            workspaceId,
            userId: req.user!.id,
            projectId,
            kind: "failure",
            providerId: capabilities.providerId,
            model: capabilities.model,
            count: 1,
            errorCode: result.code,
            errorMessage: result.error,
          });

          const httpStatus =
            result.code === "PROVIDER_UNCONFIGURED"
              ? 503
              : result.code === "PROVIDER_TIMEOUT"
              ? 504
              : result.code === "CANCELLED"
              ? 409
              : 502;

          return res.status(httpStatus).json({
            error: result.error,
            code: result.code,
            configured: result.configured,
            project: presentArtworkProjectForMember(
              db.getArtistArtworkProjectById(projectId, workspaceId)!,
              workspaceId
            ),
            quota: buildWorkspaceArtistArtworkQuota(workspaceId),
          });
        }

        const ext =
          result.format === "PNG" ? ".png" : result.format === "WEBP" ? ".webp" : ".jpg";
        const stored = storePrivateArtworkBuffer({
          workspaceId,
          projectId,
          kind: "rev",
          ext,
          buffer: result.buffer,
        });

        const nextVersion =
          (project.revisions || []).reduce((max, r) => Math.max(max, r.versionNumber), 0) + 1;
        const generationMode: ArtistArtworkRevisionRecord["generationMode"] = parentRevision
          ? "full_regeneration"
          : referenceImages.length > 0
          ? "reference_guided"
          : "initial";

        const revRecord: ArtistArtworkRevisionRecord = {
          id: "rev_" + crypto.randomUUID().substring(0, 10),
          versionNumber: nextVersion,
          parentRevisionId: parentRevision?.id,
          directionId: direction.id,
          directionName: direction.name,
          structuredSpecSummary: {
            artistContextSummary: spec.artistContextSummary,
            releaseContextSummary: spec.releaseContextSummary,
            briefSummary: spec.briefSummary,
            styleSummary: spec.styleSummary,
            compositionSummary: spec.compositionSummary,
            negativeConstraints: spec.negativeConstraints,
            revisionDeltaSummary: spec.revisionDeltaSummary,
          },
          rawProviderPrompt: spec.providerPrompt,
          providerId: result.providerId,
          model: result.model,
          generationMode,
          referenceIdsUsed,
          mimeType: result.mimeType,
          format: result.format,
          width: result.width,
          height: result.height,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
          storageKey: stored.storageKey,
          revisionNotes: revisionNotes || undefined,
          adjustments:
            parentRevision &&
            (adjustments.paletteShift ||
              adjustments.sceneChange ||
              adjustments.characterChange ||
              adjustments.compositionChange ||
              adjustments.lightingChange ||
              adjustments.addRemoveElements)
              ? {
                  paletteShift: adjustments.paletteShift,
                  sceneChange: adjustments.sceneChange,
                  characterChange: adjustments.characterChange,
                  compositionChange: adjustments.compositionChange,
                  lightingChange: adjustments.lightingChange,
                  addRemoveElements: adjustments.addRemoveElements,
                }
              : undefined,
          moderationStatus: "clear",
          qcReport: evaluateArtworkQcReport({
            width: result.width,
            height: result.height,
            format: result.format,
            aspectRatio: aspectRatio || project.aspectRatio || "1:1",
            hasBrief: Boolean(project.brief?.concept && project.brief.concept.trim().length >= 10),
            hasApprovedIdentity: Boolean(getApprovedCreativeIdentity(db.getArtistDNA(workspaceId))),
            usedReferenceCount: referenceImages.length,
            textNote: result.textNote,
          }),
          createdAt: new Date().toISOString(),
          createdBy: req.user!.id,
        } as ArtistArtworkRevisionRecord;

        const nextStatus: ArtistArtworkProjectRecord["status"] =
          nextVersion === 1 ? "concept_review" : "refinement";

        const updatedProject = db.updateArtistArtworkProject(projectId, workspaceId, (cur) => ({
          status: nextStatus,
          revisions: [...(cur.revisions || []), revRecord],
          activeRevisionId: revRecord.id,
          generationJob: {
            status: "succeeded",
            requestId,
            startedAt,
            finishedAt: new Date().toISOString(),
            providerId: result.providerId,
            model: result.model,
          },
          updatedBy: req.user!.id,
        }));

        db.recordArtistArtworkUsage({
          workspaceId,
          userId: req.user!.id,
          projectId,
          kind: "generation",
          providerId: result.providerId,
          model: result.model,
          count: 1,
          estimatedCostUsd: result.estimatedCostUsd,
        });

        db.logActivity(
          workspaceId,
          req.user!.id,
          req.user!.email,
          "GENERATE_ARTIST_ARTWORK",
          "artist_artwork_project",
          projectId,
          `Generated ${direction.name} illustration concept v${nextVersion} for '${project.title}'`
        );

        const presented = presentArtworkProjectForMember(updatedProject!, workspaceId);
        return res.status(201).json({
          project: presented,
          revision: presented.revisions.find((r) => r.id === revRecord.id),
          quota: buildWorkspaceArtistArtworkQuota(workspaceId),
        });
      } catch (err: any) {
        activeGenerationControllers.delete(projectId);
        const restoredStatus =
          (project.revisions || []).length > 0 ? "refinement" : "direction";
        db.updateArtistArtworkProject(projectId, workspaceId, {
          status: restoredStatus,
          generationJob: {
            status: "failed",
            requestId,
            startedAt,
            finishedAt: new Date().toISOString(),
            errorMessage: err?.message || "Unexpected artwork engine error",
            errorCode: "PROVIDER_ERROR",
          },
          updatedBy: req.user!.id,
        });
        db.recordArtistArtworkUsage({
          workspaceId,
          userId: req.user!.id,
          projectId,
          kind: "failure",
          providerId: capabilities.providerId,
          model: capabilities.model,
          count: 1,
          errorCode: "PROVIDER_ERROR",
          errorMessage: err?.message || "Unexpected artwork engine error",
        });
        return res.status(500).json({
          error: err?.message || "Failed to develop artwork concept",
          code: "PROVIDER_ERROR",
        });
      }
    }
  );

  apiRouter.post(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/cancel",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });

      const ctrl = activeGenerationControllers.get(projectId);
      if (ctrl) {
        ctrl.abort();
        activeGenerationControllers.delete(projectId);
      }

      const restoredStatus =
        (project.revisions || []).length > 0 ? "refinement" : "direction";
      const updated = db.updateArtistArtworkProject(projectId, workspaceId, {
        status: project.status === "generating" ? restoredStatus : project.status,
        generationJob: {
          ...(project.generationJob || {}),
          status: "cancelled",
          finishedAt: new Date().toISOString(),
          errorMessage: "Artwork development cancelled by studio admin.",
          errorCode: "CANCELLED",
        },
        updatedBy: req.user!.id,
      });

      res.json({
        success: true,
        project: presentArtworkProjectForAdmin(updated!, workspaceId),
      });
    }
  );

  apiRouter.get(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/revisions/:revisionId/file",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId, revisionId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });
      const rev = (project.revisions || []).find((r) => r.id === revisionId);
      if (!rev) return res.status(404).json({ error: "Artwork revision not found" });

      const buf = readPrivateArtworkBuffer(rev.storageKey);
      if (!buf) return res.status(404).json({ error: "Revision image file missing" });

      res.setHeader("Content-Type", rev.mimeType || "image/png");
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      return res.send(buf);
    }
  );

  // ---- Approval, Deterministic Master Export, & Library / Release Cover Integration ----

  apiRouter.post(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/approve",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });

      const targetRevId = String(req.body?.revisionId || project.activeRevisionId || "").trim();
      const rev = (project.revisions || []).find((r) => r.id === targetRevId);
      if (!rev) {
        return res.status(400).json({ error: "Develop or select an artwork concept first" });
      }
      if (rev.moderationStatus === "flagged") {
        return res.status(403).json({
          error:
            rev.moderationNote ||
            "This revision has been flagged by Creative Moderation and cannot be approved.",
          code: "REVISION_MODERATION_FLAGGED",
        });
      }

      const updated = db.updateArtistArtworkProject(projectId, workspaceId, {
        activeRevisionId: rev.id,
        approvedRevisionId: rev.id,
        status: "approved",
        updatedBy: req.user!.id,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "APPROVE_ARTIST_ARTWORK",
        "artist_artwork_project",
        projectId,
        `Approved revision v${rev.versionNumber} for artwork project '${project.title}'`
      );

      res.json({
        project: presentArtworkProjectForAdmin(updated!, workspaceId),
        quota: buildWorkspaceArtistArtworkQuota(workspaceId),
      });
    }
  );

  apiRouter.post(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/export",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });

      const quota = buildWorkspaceArtistArtworkQuota(workspaceId);
      if (quota.exportsUsed >= quota.exportsLimit) {
        return res.status(403).json({
          error: `Monthly export allowance reached (${quota.exportsUsed}/${quota.exportsLimit}). Upgrade to Artist Pro for expanded exports.`,
          code: "EXPORT_QUOTA_EXCEEDED",
          quota,
        });
      }

      const body = req.body || {};
      const revisionId = String(
        body.revisionId || project.approvedRevisionId || project.activeRevisionId || ""
      ).trim();
      const rev = (project.revisions || []).find((r) => r.id === revisionId);
      if (!rev) {
        return res.status(400).json({ error: "No artwork revision available for export" });
      }
      if (rev.moderationStatus === "flagged") {
        return res.status(403).json({
          error: "Flagged revisions cannot be exported.",
          code: "REVISION_MODERATION_FLAGGED",
        });
      }

      const format: "png" | "jpeg" = body.format === "jpeg" ? "jpeg" : "png";
      const targetResolution: "native" | "3000x3000" =
        body.targetResolution === "native" ? "native" : "3000x3000";
      const cleanTextFree =
        body.cleanTextFree !== undefined
          ? Boolean(body.cleanTextFree)
          : Boolean(project.typography?.cleanTextFree);
      const typography = body.typography
        ? sanitizeTypographyPatch(body.typography, project.typography)
        : project.typography;

      const sourceBuffer = await readPrivateArtworkBufferDurable(rev.storageKey);
      if (!sourceBuffer) {
        return res.status(404).json({
          code: "ARTWORK_SOURCE_MISSING",
          error: "Source artwork file missing in private storage.",
        });
      }

      try {
        const rendered = await renderArtworkMasterExport({
          sourceBuffer,
          sourceMimeType: rev.mimeType,
          format,
          targetResolution,
          typography,
          cleanTextFree,
        });

        const exportRecord: ArtistArtworkProjectRecord["exportHistory"][number] = {
          id: "exp_" + crypto.randomUUID().substring(0, 10),
          revisionId: rev.id,
          format,
          targetResolution,
          textFree: rendered.textFree,
          typographyIncluded: rendered.typographyComposited,
          width: rendered.exportedWidth,
          height: rendered.exportedHeight,
          nativeWidth: rendered.nativeWidth,
          nativeHeight: rendered.nativeHeight,
          upscaled: rendered.upscaled,
          sizeBytes: rendered.sizeBytes,
          sha256: rendered.sha256,
          createdAt: new Date().toISOString(),
          createdBy: req.user!.id,
        };

        const updatedProject = db.updateArtistArtworkProject(projectId, workspaceId, (cur) => ({
          typography,
          status: cur.status === "archived" ? ("archived" as const) : ("exported" as const),
          exportHistory: [exportRecord, ...(cur.exportHistory || [])].slice(0, 25),
          updatedBy: req.user!.id,
        }));

        db.recordArtistArtworkUsage({
          workspaceId,
          userId: req.user!.id,
          projectId,
          kind: "export",
          providerId: rev.providerId,
          model: rev.model,
          count: 1,
        });

        const releaseForProject = project.releaseId
          ? db.getReleases(workspaceId).find((r) => r.id === project.releaseId)
          : undefined;
        const releasePinnedId =
          releaseForProject?.campaignPackage?.creativeIdentityVersionId ||
          releaseForProject?.campaignPackage?.contextBrief?.creativeIdentityVersionId;
        const brainCtx = resolveCreativeBrainContext({
          workspaceId,
          pinnedIdentityVersionId: releasePinnedId,
        });
        const qcReport = validateCreativeCompositionQc({
          aspectRatio: project.aspectRatio === "16:9" ? "1:1" : project.aspectRatio,
          targetDimensions: { width: rendered.exportedWidth, height: rendered.exportedHeight },
          identityState: brainCtx.identityState,
          approvedIdentityVersionId: brainCtx.approvedIdentityVersionId,
          headline: cleanTextFree ? project.title : typography.releaseTitle || project.title,
          renderedBuffer: rendered.buffer,
        });

        const safeSlug = (project.title || "keedohub-artwork")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 48);
        const fileName = `${safeSlug || "artwork"}-v${rev.versionNumber}-${rendered.exportedWidth}x${rendered.exportedHeight}${rendered.ext}`;

        if (req.query?.download === "1" || body.returnBinary === true) {
          res.setHeader("Content-Type", rendered.mimeType);
          res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
          res.setHeader("Content-Length", String(rendered.buffer.length));
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("X-Artwork-Width", String(rendered.exportedWidth));
          res.setHeader("X-Artwork-Height", String(rendered.exportedHeight));
          res.setHeader("X-Artwork-Upscaled", String(rendered.upscaled));
          res.setHeader("X-Artwork-SHA256", rendered.sha256);
          res.setHeader("X-Artwork-QC-Passed", String(qcReport.passed));
          return res.send(rendered.buffer);
        }

        return res.json({
          exportRecord,
          qcReport,
          fileName,
          mimeType: rendered.mimeType,
          imageDataUrl: `data:${rendered.mimeType};base64,${rendered.buffer.toString("base64")}`,
          project: presentArtworkProjectForMember(updatedProject!, workspaceId),
          quota: buildWorkspaceArtistArtworkQuota(workspaceId),
        });
      } catch (err: any) {
        const message = err?.message || "Failed to composite and export master artwork.";
        console.error("[ArtworkExport] Render failed:", { projectId, workspaceId, message });
        return res.status(500).json({
          code: "ARTWORK_RENDER_FAILED",
          error: `Render Failed: ${message}`,
        });
      }
    }
  );

  apiRouter.post(
    "/admin/artwork-studio/workspaces/:workspaceId/projects/:projectId/save-to-library",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      const { workspaceId, projectId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId, workspaceId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });

      const config = getResolvedAdminArtworkConfig();
      const body = req.body || {};
      const revisionId = String(
        body.revisionId || project.approvedRevisionId || project.activeRevisionId || ""
      ).trim();
      const rev = (project.revisions || []).find((r) => r.id === revisionId);
      if (!rev) {
        return res.status(400).json({ error: "Select an artwork revision first" });
      }
      if (rev.moderationStatus === "flagged") {
        return res.status(403).json({
          error: "Flagged revisions cannot be saved to Library or applied to a release.",
          code: "REVISION_MODERATION_FLAGGED",
        });
      }

      const applyToRelease = Boolean(body.applyToRelease);
      const targetReleaseId = applyToRelease
        ? String(body.releaseId || project.releaseId || "").trim()
        : "";

      if (applyToRelease) {
        if (!targetReleaseId) {
          return res
            .status(400)
            .json({ error: "Select an active Release to attach this cover artwork to" });
        }
        const release = db.getReleases(workspaceId).find((r) => r.id === targetReleaseId);
        if (!release) {
          return res.status(404).json({ error: "Target release not found in this workspace" });
        }
        if (release.status === "cancelled") {
          return res
            .status(409)
            .json({ error: "Cannot attach cover artwork to a cancelled release" });
        }
        if (config.requireModerationBeforePublic && rev.moderationStatus !== "approved") {
          return res.status(403).json({
            error:
              "Workspace moderation policy requires admin approval before applying studio artwork as public Release cover art.",
            code: "MODERATION_APPROVAL_REQUIRED",
          });
        }
      }

      const sourceBuffer = await readPrivateArtworkBufferDurable(rev.storageKey);
      if (!sourceBuffer) {
        return res.status(404).json({
          code: "ARTWORK_SOURCE_MISSING",
          error: "Source revision file missing in private storage.",
        });
      }

      const format = body.format === "jpeg" ? "jpeg" : "png";
      const targetResolution =
        body.targetResolution === "native" ? "native" : "3000x3000";
      const cleanTextFree =
        body.cleanTextFree !== undefined
          ? Boolean(body.cleanTextFree)
          : Boolean(project.typography?.cleanTextFree);
      const typography = body.typography
        ? sanitizeTypographyPatch(body.typography, project.typography)
        : project.typography;

      let rendered: Awaited<ReturnType<typeof renderArtworkMasterExport>>;
      try {
        rendered = await renderArtworkMasterExport({
          sourceBuffer,
          sourceMimeType: rev.mimeType,
          format,
          targetResolution,
          typography,
          cleanTextFree,
        });
      } catch (err: any) {
        const message = err?.message || "Failed to composite master artwork.";
        console.error("[ArtworkSaveToLibrary] Render failed:", { projectId, workspaceId, message });
        return res.status(500).json({
          code: "ARTWORK_RENDER_FAILED",
          error: `Render Failed: ${message}`,
        });
      }

      const quota = buildWorkspaceArtistArtworkQuota(workspaceId);
      if (quota.storageBytesUsed + rendered.sizeBytes > quota.storageBytesLimit) {
        return res.status(403).json({
          error:
            "Workspace storage quota exceeded. Free up space in My Work or upgrade to Artist Pro.",
          code: "STORAGE_QUOTA_EXCEEDED",
          quota,
        });
      }

      const assetName = String(
        body.name || `${project.title} (${rendered.exportedWidth}x${rendered.exportedHeight})`
      )
        .trim()
        .slice(0, 180);

      let savedAsset: any;
      let updatedRelease: any = null;

      const artworkPurpose = project.brief?.artworkPurpose || "cover_artwork";

      if (applyToRelease && targetReleaseId) {
        const storedCover = await storeCoverImageDurable({
          workspaceId,
          releaseId: targetReleaseId,
          ext: rendered.ext,
          buffer: rendered.buffer,
        });

        const attached = db.attachUploadedReleaseCover(
          workspaceId,
          targetReleaseId,
          {
            name: assetName,
            category: "cover",
            assetKind: "cover",
            url: storedCover.publicPath,
            size: storedCover.sizeBytes,
            mimeType: rendered.mimeType,
            dimensions: `${rendered.exportedWidth}x${rendered.exportedHeight}`,
            fileExtension: rendered.ext,
            sha256: storedCover.sha256,
            storageKey: storedCover.storageKey,
            tags: ["illustrated-artwork-studio", rev.directionId, project.title],
            metadata: {
              source: "artist_artwork_studio",
              artworkPurpose,
              artworkProjectId: project.id,
              revisionId: rev.id,
              versionNumber: rev.versionNumber,
              directionId: rev.directionId,
              textFree: rendered.textFree,
              upscaled: rendered.upscaled,
              nativeDimensions: `${rendered.nativeWidth}x${rendered.nativeHeight}`,
            },
          },
          {
            width: rendered.exportedWidth,
            height: rendered.exportedHeight,
            aspectRatio: Math.round((rendered.exportedWidth / rendered.exportedHeight) * 100) / 100,
            format: rendered.format,
            mimeType: rendered.mimeType,
            sizeBytes: storedCover.sizeBytes,
            warnings: rendered.upscaled
              ? [
                  `Mastered to ${rendered.exportedWidth}×${rendered.exportedHeight}px via Lanczos resampling from ${rendered.nativeWidth}×${rendered.nativeHeight}px native generation.`,
                ]
              : [],
            meetsSquareMaster:
              rendered.exportedWidth >= 3000 && rendered.exportedHeight >= 3000,
            source: "uploaded",
            updatedAt: new Date().toISOString(),
          }
        );
        savedAsset = attached.asset;
        updatedRelease = attached.release;
      } else {
        const dataUrl = `data:${rendered.mimeType};base64,${rendered.buffer.toString("base64")}`;
        savedAsset = db.createAsset(workspaceId, {
          name: assetName,
          category: "artwork",
          assetKind: artworkPurpose === "cover_artwork" ? "cover" : "visual",
          visibility: "workspace_private",
          releaseId: artworkPurpose === "cover_artwork" ? undefined : project.releaseId,
          url: dataUrl,
          size: rendered.sizeBytes,
          mimeType: rendered.mimeType,
          dimensions: `${rendered.exportedWidth}x${rendered.exportedHeight}`,
          fileExtension: rendered.ext,
          sha256: rendered.sha256,
          tags: ["illustrated-artwork-studio", rev.directionId, project.title],
          metadata: {
            source: "artist_artwork_studio",
            artworkPurpose,
            artworkProjectId: project.id,
            revisionId: rev.id,
            versionNumber: rev.versionNumber,
            directionId: rev.directionId,
            textFree: rendered.textFree,
            upscaled: rendered.upscaled,
            nativeDimensions: `${rendered.nativeWidth}x${rendered.nativeHeight}`,
          },
        });
      }

      const nowIso = new Date().toISOString();
      const updatedProject = db.updateArtistArtworkProject(projectId, workspaceId, (cur) => ({
        releaseId: applyToRelease && targetReleaseId ? targetReleaseId : cur.releaseId,
        approvedRevisionId: cur.approvedRevisionId || rev.id,
        status: applyToRelease ? "exported" : cur.status === "archived" ? "archived" : "approved",
        savedAssetIds: Array.from(new Set([...(cur.savedAssetIds || []), savedAsset.id])),
        releaseCoverAppliedAt: applyToRelease ? nowIso : cur.releaseCoverAppliedAt,
        typography,
        updatedBy: req.user!.id,
      }));

      db.recordArtistArtworkUsage({
        workspaceId,
        userId: req.user!.id,
        projectId,
        kind: "library_save",
        providerId: rev.providerId,
        model: rev.model,
        count: 1,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        applyToRelease ? "APPLY_ARTWORK_TO_RELEASE" : "SAVE_ARTWORK_TO_LIBRARY",
        "asset",
        savedAsset.id,
        applyToRelease
          ? `Applied illustrated artwork '${assetName}' as cover art for release '${updatedRelease?.title}'`
          : `Saved illustrated artwork '${assetName}' to My Work Library`
      );

      const targetReleaseForSave = targetReleaseId
        ? db.getReleases(workspaceId).find((r) => r.id === targetReleaseId)
        : undefined;
      const savePinnedId =
        targetReleaseForSave?.campaignPackage?.creativeIdentityVersionId ||
        targetReleaseForSave?.campaignPackage?.contextBrief?.creativeIdentityVersionId;
      const saveBrainCtx = resolveCreativeBrainContext({
        workspaceId,
        pinnedIdentityVersionId: savePinnedId,
      });
      const qcReport = validateCreativeCompositionQc({
        aspectRatio: project.aspectRatio === "16:9" ? "1:1" : project.aspectRatio,
        targetDimensions: { width: rendered.exportedWidth, height: rendered.exportedHeight },
        identityState: saveBrainCtx.identityState,
        approvedIdentityVersionId: saveBrainCtx.approvedIdentityVersionId,
        headline: cleanTextFree ? project.title : typography.releaseTitle || project.title,
        renderedBuffer: rendered.buffer,
      });

      res.status(201).json({
        success: true,
        asset: savedAsset,
        release: updatedRelease,
        upscaled: rendered.upscaled,
        nativeDimensions: `${rendered.nativeWidth}x${rendered.nativeHeight}`,
        exportedDimensions: `${rendered.exportedWidth}x${rendered.exportedHeight}`,
        qcReport,
        project: presentArtworkProjectForMember(updatedProject!, workspaceId),
        quota: buildWorkspaceArtistArtworkQuota(workspaceId),
      });
    }
  );

  // =========================================================================
  // ADMIN CREATIVE CONTROL FOR ARTIST ILLUSTRATED ARTWORK ENGINE
  // =========================================================================

  apiRouter.get(
    "/admin/artwork-studio/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: Request, res: Response) => {
      const config = getResolvedAdminArtworkConfig();
      const provider = getActiveArtworkProvider();
      const capabilities = provider.getCapabilities(config.preferredModel);
      const directions = getAllResolvedDirections();
      const allProjects = db.getAllArtistArtworkProjects();
      const allLogs = db.getArtistArtworkUsageLogs({ limit: 200 });

      let totalRevisions = 0;
      let flaggedRevisions = 0;
      const moderationQueue: any[] = [];

      for (const proj of allProjects) {
        const revs = proj.revisions || [];
        totalRevisions += revs.length;
        const flaggedCount = revs.filter((r) => r.moderationStatus === "flagged").length;
        flaggedRevisions += flaggedCount;
        const latestRev = revs[revs.length - 1];
        if (latestRev) {
          const dir = directions.find((d) => d.id === latestRev.directionId);
          moderationQueue.push({
            projectId: proj.id,
            workspaceId: proj.workspaceId,
            projectTitle: proj.title,
            artistName: proj.brief?.artistName || "Artist",
            directionName: dir?.name || latestRev.directionName || latestRev.directionId,
            status: proj.status,
            revisionCount: revs.length,
            latestRevision: {
              id: latestRev.id,
              versionNumber: latestRev.versionNumber,
              moderationStatus: latestRev.moderationStatus,
              moderationNote: latestRev.moderationNote,
              fileUrl: `/api/admin/artwork-studio/projects/${encodeURIComponent(
                proj.id
              )}/revisions/${encodeURIComponent(latestRev.id)}/file`,
              createdAt: latestRev.createdAt,
            },
            updatedAt: proj.updatedAt,
          });
        }
      }

      let totalGenerations = 0;
      let totalExports = 0;
      let totalFailures = 0;
      let estimatedCostUsd = 0;

      for (const log of db.getArtistArtworkUsageLogs({ limit: 8000 })) {
        if (log.kind === "generation") {
          totalGenerations += log.count || 1;
          estimatedCostUsd += Number(log.estimatedCostUsd || 0);
        } else if (log.kind === "export") {
          totalExports += log.count || 1;
        } else if (log.kind === "failure") {
          totalFailures += log.count || 1;
        }
      }

      const canonicalRegistry = getCanonicalStyleRegistry({
        includeArchivedPhotoComposite: true,
        includeDisabled: true,
      });

      res.json({
        capabilities,
        config,
        directions,
        coverDirections: resolveReleaseCoverDirections(getCanonicalDirectionOverrides()),
        canonicalRegistry: {
          families: canonicalRegistry.families,
          counts: canonicalRegistry.counts,
          archivedPhotoCompositePresetIds: canonicalRegistry.archivedPhotoCompositePresetIds,
        },
        stats: {
          totalProjects: allProjects.length,
          approvedProjects: allProjects.filter(
            (p) => p.status === "approved" || p.status === "exported"
          ).length,
          exportedProjects: allProjects.filter((p) => p.status === "exported").length,
          totalRevisions,
          totalGenerations,
          totalExports,
          totalFailures,
          estimatedCostUsd: Math.round(estimatedCostUsd * 100) / 100,
          flaggedRevisions,
        },
        recentUsageLogs: allLogs.slice(0, 60),
        moderationQueue: moderationQueue.slice(0, 40),
      });
    }
  );

  apiRouter.get(
    "/admin/artwork-studio/projects/:projectId/revisions/:revisionId/file",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: Request, res: Response) => {
      const { projectId, revisionId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });
      const rev = (project.revisions || []).find((r) => r.id === revisionId);
      if (!rev) return res.status(404).json({ error: "Revision not found" });
      const buf = readPrivateArtworkBuffer(rev.storageKey);
      if (!buf) return res.status(404).json({ error: "Revision image missing" });

      res.setHeader("Content-Type", rev.mimeType || "image/png");
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      return res.send(buf);
    }
  );

  apiRouter.put(
    "/admin/artwork-studio/config",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const body = req.body || {};
      const current = getResolvedAdminArtworkConfig();
      const next: AdminArtworkStudioConfigRecord = {
        ...current,
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : current.enabled,
        activeProviderId:
          typeof body.activeProviderId === "string" && body.activeProviderId.trim()
            ? body.activeProviderId.trim().slice(0, 60)
            : current.activeProviderId,
        preferredModel:
          body.preferredModel !== undefined
            ? String(body.preferredModel || "").trim().slice(0, 120)
            : current.preferredModel,
        allowReferenceUpload:
          body.allowReferenceUpload !== undefined
            ? Boolean(body.allowReferenceUpload)
            : current.allowReferenceUpload,
        allowFreeTierGeneration:
          body.allowFreeTierGeneration !== undefined
            ? Boolean(body.allowFreeTierGeneration)
            : current.allowFreeTierGeneration,
        maxRefUploadsPerProject:
          body.maxRefUploadsPerProject !== undefined
            ? Math.max(1, Math.min(8, Number(body.maxRefUploadsPerProject || 4)))
            : current.maxRefUploadsPerProject,
        dailyThrottlePerWorkspace:
          body.dailyThrottlePerWorkspace !== undefined
            ? Math.max(1, Math.min(500, Number(body.dailyThrottlePerWorkspace || 40)))
            : current.dailyThrottlePerWorkspace,
        blockedTerms:
          body.blockedTerms !== undefined
            ? normalizeStringArray(body.blockedTerms, 100, 60)
            : current.blockedTerms,
        requireModerationBeforePublic:
          body.requireModerationBeforePublic !== undefined
            ? Boolean(body.requireModerationBeforePublic)
            : current.requireModerationBeforePublic,
        updatedAt: new Date().toISOString(),
        updatedBy: req.user!.email,
      };

      db.updatePlatformSettings({ artistArtworkConfig: next, updatedBy: req.user!.email });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "ARTWORK_STUDIO_CONFIG_UPDATED",
        targetType: "artist_artwork_studio",
        targetId: "global",
        targetName: "Artist Illustrated Artwork Studio Config",
        details: {
          enabled: next.enabled,
          preferredModel: next.preferredModel,
          allowFreeTierGeneration: next.allowFreeTierGeneration,
          dailyThrottlePerWorkspace: next.dailyThrottlePerWorkspace,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({
        success: true,
        config: next,
        capabilities: getActiveArtworkProvider().getCapabilities(next.preferredModel),
      });
    }
  );

  apiRouter.post(
    "/admin/artwork-studio/directions",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const body = req.body || {};
      const nameCheck = validateBoundedString(body.name, "Direction name", {
        required: true,
        maxLength: 80,
      });
      if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });
      const langCheck = validateBoundedString(body.visualLanguage, "Visual language", {
        required: true,
        maxLength: 600,
      });
      if (!langCheck.ok) return res.status(400).json({ error: langCheck.error });

      const rawId = String(body.id || nameCheck.value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60);
      if (!rawId) return res.status(400).json({ error: "Valid direction identifier required" });

      const existingAll = getAllResolvedDirections();
      if (existingAll.some((d) => d.id === rawId)) {
        return res.status(409).json({ error: "A visual direction with this ID already exists" });
      }

      const newDir: IllustratedVisualDirection = {
        id: rawId,
        name: nameCheck.value,
        familyLabel: String(body.familyLabel || "Custom Studio Recipe").trim().slice(0, 60),
        tagline: String(body.tagline || langCheck.value).trim().slice(0, 160),
        visualLanguage: langCheck.value,
        lineworkAndShading: String(
          body.lineworkAndShading || "Bold expressive ink contours with layered halftone shading"
        )
          .trim()
          .slice(0, 400),
        colorStrategy: String(
          body.colorStrategy || "High-contrast music cover harmony"
        )
          .trim()
          .slice(0, 400),
        textureNotes: String(body.textureNotes || "Crisp screenprint & Bristol texture")
          .trim()
          .slice(0, 300),
        typographyPairing: String(body.typographyPairing || "editorial_bold").trim().slice(0, 40),
        avoidNotes: String(body.avoidNotes || "stock borders, cluttered watermarks")
          .trim()
          .slice(0, 300),
        swatchHexes:
          Array.isArray(body.swatchHexes) && body.swatchHexes.length >= 2
            ? body.swatchHexes.slice(0, 4).map((h: any) => sanitizeHexColor(h, "#D4A373"))
            : ["#18181B", "#3E627A", "#D4A373", "#EDE8DF"],
        tierAccess: body.tierAccess === "pro" ? "pro" : "free",
        enabled: body.enabled !== false,
        featured: Boolean(body.featured),
        sortOrder: existingAll.length + 1,
      };

      const storedOverrides = Array.isArray(db.getPlatformSettings()?.artistArtworkDirections)
        ? [...(db.getPlatformSettings()!.artistArtworkDirections || [])]
        : [];
      storedOverrides.push(newDir);
      db.updatePlatformSettings({
        artistArtworkDirections: storedOverrides,
        updatedBy: req.user!.email,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "ARTWORK_DIRECTION_CREATED",
        targetType: "artist_artwork_direction",
        targetId: newDir.id,
        targetName: newDir.name,
        details: { tierAccess: newDir.tierAccess, enabled: newDir.enabled },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({
        success: true,
        direction: newDir,
        directions: getAllResolvedDirections(),
      });
    }
  );

  apiRouter.put(
    "/admin/artwork-studio/directions/:directionId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const directionId = req.params.directionId;
      const existingAll = getAllResolvedDirections();
      const target = existingAll.find((d) => d.id === directionId);
      if (!target) {
        return res.status(404).json({ error: "Visual direction not found" });
      }

      const body = req.body || {};
      const updatedDir: IllustratedVisualDirection = {
        ...target,
        ...(body.name ? { name: String(body.name).trim().slice(0, 80) } : {}),
        ...(body.familyLabel ? { familyLabel: String(body.familyLabel).trim().slice(0, 60) } : {}),
        ...(body.tagline !== undefined ? { tagline: String(body.tagline).trim().slice(0, 160) } : {}),
        ...(body.visualLanguage !== undefined
          ? { visualLanguage: String(body.visualLanguage).trim().slice(0, 600) }
          : {}),
        ...(body.lineworkAndShading !== undefined
          ? { lineworkAndShading: String(body.lineworkAndShading).trim().slice(0, 400) }
          : {}),
        ...(body.colorStrategy !== undefined
          ? { colorStrategy: String(body.colorStrategy).trim().slice(0, 400) }
          : {}),
        ...(body.textureNotes !== undefined
          ? { textureNotes: String(body.textureNotes).trim().slice(0, 300) }
          : {}),
        ...(body.avoidNotes !== undefined
          ? { avoidNotes: String(body.avoidNotes).trim().slice(0, 300) }
          : {}),
        ...(body.tierAccess === "free" || body.tierAccess === "pro"
          ? { tierAccess: body.tierAccess }
          : {}),
        ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
        ...(body.featured !== undefined ? { featured: Boolean(body.featured) } : {}),
        ...(Array.isArray(body.swatchHexes) && body.swatchHexes.length >= 2
          ? { swatchHexes: body.swatchHexes.slice(0, 4).map((h: any) => sanitizeHexColor(h, "#D4A373")) }
          : {}),
      };

      const storedOverrides = Array.isArray(db.getPlatformSettings()?.artistArtworkDirections)
        ? [...(db.getPlatformSettings()!.artistArtworkDirections || [])]
        : [];
      const idx = storedOverrides.findIndex((o: any) => o?.id === directionId);
      if (idx >= 0) {
        storedOverrides[idx] = updatedDir;
      } else {
        storedOverrides.push(updatedDir);
      }

      db.updatePlatformSettings({
        artistArtworkDirections: storedOverrides,
        updatedBy: req.user!.email,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "ARTWORK_DIRECTION_UPDATED",
        targetType: "artist_artwork_direction",
        targetId: updatedDir.id,
        targetName: updatedDir.name,
        details: { tierAccess: updatedDir.tierAccess, enabled: updatedDir.enabled },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({
        success: true,
        direction: updatedDir,
        directions: getAllResolvedDirections(),
      });
    }
  );

  apiRouter.post(
    "/admin/artwork-studio/projects/:projectId/revisions/:revisionId/moderate",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const { projectId, revisionId } = req.params;
      const project = db.getArtistArtworkProjectById(projectId);
      if (!project) return res.status(404).json({ error: "Artwork project not found" });

      const revIndex = (project.revisions || []).findIndex((r) => r.id === revisionId);
      if (revIndex < 0) return res.status(404).json({ error: "Revision not found" });

      const status = String(req.body?.moderationStatus || "clear");
      if (status !== "clear" && status !== "flagged" && status !== "approved") {
        return res.status(400).json({ error: "Invalid moderationStatus" });
      }
      const moderationNote =
        typeof req.body?.moderationNote === "string"
          ? req.body.moderationNote.trim().slice(0, 300)
          : undefined;

      const updated = db.updateArtistArtworkProject(projectId, project.workspaceId, (cur) => {
        const nextRevs = [...(cur.revisions || [])];
        nextRevs[revIndex] = {
          ...nextRevs[revIndex],
          moderationStatus: status,
          moderationNote,
        };
        const approvedRemoved =
          status === "flagged" && cur.approvedRevisionId === revisionId;
        return {
          revisions: nextRevs,
          approvedRevisionId: approvedRemoved ? undefined : cur.approvedRevisionId,
          status: approvedRemoved ? "refinement" : cur.status,
          updatedBy: req.user!.email,
        };
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "ARTWORK_REVISION_MODERATED",
        targetType: "artist_artwork_revision",
        targetId: revisionId,
        targetName: `${project.title} (v${project.revisions[revIndex].versionNumber})`,
        details: { moderationStatus: status, moderationNote },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({
        success: true,
        project: updated ? presentArtworkProjectForMember(updated, project.workspaceId) : null,
      });
    }
  );
}
