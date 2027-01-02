import path from "node:path";
import fs from "node:fs";
import type { Router, Response, NextFunction } from "express";
import { db } from "../db";
import { generateThumbnailDerivative, parseThumbnailVariant } from "../audio/thumbnailService";
import { getGeminiProviderSummary } from "../ai/geminiClient";
import { getApprovedCreativeIdentity } from "../domain/creativeIdentityGovernance";
import {
  buildBlueprintElements,
  generateCreativeBrainVariations,
  regenerateSingleVariation,
  resolveCreativeBrainContext,
} from "../domain/creativeBrainEngine";
import {
  ALL_LAYOUT_STRUCTURES,
  KEEDOHUB_DESIGN_DNA,
  PLATFORM_DESTINATIONS,
  getElementCatalogGrouped,
  getPlatformDestinationSpec,
  sanitizeElementOverrides,
} from "../domain/templateBrainElements";
import {
  ARTIST_CONTENT_STUDIO_COLLECTIONS,
  ARTIST_CONTENT_STUDIO_TEMPLATES,
  getContentStudioTemplateByKey,
  renderArtistContentStudioTemplatePng,
} from "../domain/artistContentStudio";
import { normalizeEvergreenAccess } from "../domain/artistProductCatalog";
import {
  CONTENT_STUDIO_GOALS,
  CONTENT_STUDIO_ITEM_STATUSES,
  CONTENT_STUDIO_PILLARS,
  CONTENT_STUDIO_PLATFORMS,
  CONTENT_STUDIO_SIX_FAMILIES,
  CONTENT_STUDIO_SUBMISSION_TYPES,
  CONTENT_STUDIO_VISUAL_FAMILIES,
  VALID_CONTENT_RATIOS,
  VALID_GOALS,
  VALID_ITEM_STATUSES,
  VALID_PILLAR_IDS,
  VALID_PLATFORMS,
  VALID_REQUEST_STATUSES,
  VALID_SUBMISSION_TYPES,
  VALID_VISUAL_FAMILIES,
  buildArtistContentFoundationSummary,
  canTransitionContentItemStatus,
  detectReleaseLinkageInPayload,
  formatRequestStatusForArtist,
  getContentStudioFoundationReadiness,
  getSubmissionTypeLabel,
  serializeContentAssetForArtist,
  serializeContentItemForArtist,
  serializeContentPlanForArtist,
  serializeContentRequestForArtist,
} from "../domain/artistContentStudioV2";
import {
  CONTENT_FORMAT_LABELS,
  VALID_CONTENT_FORMATS,
  collectArtistPlannerContext,
  generatePersonalizedWeeklyPlan,
  getMondayIsoDate,
  regenerateSinglePlanSlot,
} from "../domain/artistContentPlanner";
import {
  generateAiContentImageForItem,
  generateAiCopyForItem,
  generateStructuredContentBrief,
  getWorkspaceApprovedNonReleasePhotos,
  getWorkspaceDailyAiUsageSummary,
  resolveApprovedPhotoBuffer,
} from "../domain/artistContentProducer";
import {
  computeContentStudioWorkflowInsights,
  enrichContentItemForArtist,
  getFutureSocialIntegrationReadiness,
  getVerifiedVisibleAssetsForItem,
  validateItemForPlatformPublish,
} from "../domain/contentPublishingEngine";
import {
  analyzeContentStudioIntelligence,
  generatePlatformCopyAdaptations,
} from "../domain/artistContentIntelligence";
import {
  renderContentStudioDirectionPng,
  renderCreativeBrainPlanPreviewDataUri,
  renderSecondaryStudioTemplateForItem,
} from "../domain/artistContentRenderer";
import {
  adminOverridePresenceMemory,
  buildAdminPresenceOverview,
  buildPresenceWorkspaceOverview,
  buildRolling30DaySummary,
  evaluatePresenceQualityGate,
  generateRolling30DayProgramme,
  getLearnedPresencePreferences,
  recordPresenceFeedbackSignal,
  syncPresenceItemToWorkDesk,
} from "../domain/artistPresenceEngine";
import {
  readPrivateArtworkBufferDurable,
  storePrivateArtworkBufferDurable,
} from "../audio/artworkStudioStorage";
import { decodeCoverDataUri, inspectCoverImageBuffer } from "../audio/imageInspector";
import type {
  ArtistContentItemRecord,
  ArtistContentPlanSlot,
  ArtistContentStudioAspectRatio,
  ArtistContentStudioThemeMode,
  ContentStudioFormat,
  ContentStudioGoal,
  ContentStudioItemStatus,
  ContentStudioPillarId,
  ContentStudioPlatform,
  ContentStudioProductionJobRecord,
  ContentStudioProductionMethod,
  ContentStudioVisualFamily,
  CreativeBrainCompositionPlan,
  CreativeBrainElementSelection,
  CreativeBrainPlatformDestination,
} from "../../src/types";

export interface ArtistContentStudioRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceAccess: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceIdentity: (identity: "artist") => (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (allowedRoles?: ("super_admin" | "admin" | "support")[]) => (req: any, res: Response, next: NextFunction) => void;
  isFullSystemAdmin: (role: string | undefined) => boolean;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

const VALID_RATIOS = new Set<ArtistContentStudioAspectRatio>(["1:1", "4:5", "9:16"]);
const VALID_THEMES = new Set<ArtistContentStudioThemeMode>(["dna", "obsidian", "ivory"]);
const SAFE_HEX_RE = /^#[0-9a-fA-F]{6}$/;

function cleanField(val: unknown, max = 180): string {
  return String(val ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, max);
}

function resolveWorkspaceDnaPalette(workspaceId: string) {
  const dna = db.getArtistDNA(workspaceId) as any;
  const vi = getApprovedCreativeIdentity(dna) || {};
  const colors = vi?.colorPalette || {};
  const prefs = dna?.preferences?.preferredColours || {};
  const primaryHex =
    (SAFE_HEX_RE.test(colors?.primary || "") && colors.primary) ||
    (SAFE_HEX_RE.test(prefs?.primary || "") && prefs.primary) ||
    "#27272A";
  const accentHex =
    (SAFE_HEX_RE.test(colors?.accent || "") && colors.accent) ||
    (SAFE_HEX_RE.test(prefs?.accent || "") && prefs.accent) ||
    (SAFE_HEX_RE.test(colors?.primary || "") || SAFE_HEX_RE.test(prefs?.primary || "")
      ? primaryHex
      : "#A1A1AA");
  const secondaryHex =
    (SAFE_HEX_RE.test(colors?.secondary || "") && colors.secondary) ||
    (SAFE_HEX_RE.test(prefs?.secondary || "") && prefs.secondary) ||
    "#F4EFE6";
  const bgHex =
    (SAFE_HEX_RE.test(colors?.canvas || "") && colors.canvas) ||
    (SAFE_HEX_RE.test(colors?.background || "") && colors.background) ||
    (SAFE_HEX_RE.test(prefs?.canvas || "") && prefs.canvas) ||
    "#0B0B0E";
  return {
    artistName: String(dna?.stageName || dna?.artistName || db.getWorkspaceById(workspaceId)?.name || "Artist"),
    genre: String(dna?.primaryGenre || dna?.genre || "Independent Music"),
    primaryHex: primaryHex.toUpperCase(),
    accentHex: accentHex.toUpperCase(),
    secondaryHex: secondaryHex.toUpperCase(),
    bgHex: bgHex.toUpperCase(),
    photoUrl:
      typeof dna?.pressPhotoUrl === "string" && dna.pressPhotoUrl.trim()
        ? dna.pressPhotoUrl.trim()
        : typeof dna?.portraitUrl === "string" && dna.portraitUrl.trim()
        ? dna.portraitUrl.trim()
        : typeof dna?.logoUrl === "string" && dna.logoUrl.trim()
        ? dna.logoUrl.trim()
        : typeof dna?.avatarUrl === "string"
        ? dna.avatarUrl
        : "",
  };
}

function resolveSafeLocalArtistPhoto(photoUrl: string): string | null {
  if (!photoUrl || !photoUrl.startsWith("/uploads/")) return null;
  const uploadsRoot = path.resolve(process.cwd(), "uploads");
  const candidate = path.resolve(process.cwd(), "." + photoUrl.split("?")[0]);
  if (!candidate.startsWith(uploadsRoot + path.sep)) return null;
  return fs.existsSync(candidate) ? candidate : null;
}

function resolveContentStudioEffectiveTier(workspaceId: string): "free" | "pro" | "premier" {
  const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
  if (entitlements?.effectiveTier === "premier") return "premier";
  if (entitlements?.effectiveTier === "pro") return "pro";
  return "free";
}

function resolveMonthlySaveLimit(effectiveTier: "free" | "pro" | "premier"): number {
  if (effectiveTier === "premier") return 100;
  if (effectiveTier === "pro") return 25;
  return 0;
}

function countSavesThisMonth(items: Array<{ createdAt?: string }>): number {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return items.filter((item) => {
    if (!item?.createdAt) return false;
    const d = new Date(item.createdAt);
    return !Number.isNaN(d.getTime()) && d.getUTCFullYear() === y && d.getUTCMonth() === m;
  }).length;
}

function isTemplateUnlocked(params: {
  tierAccess: "free" | "pro";
  effectiveTier: "free" | "pro" | "premier";
  adminApproved: boolean;
}): { unlocked: boolean; accessState: "available" | "upgrade_required" | "locked_admin_approval"; reason: string } {
  if (!params.adminApproved) {
    return {
      unlocked: false,
      accessState: "locked_admin_approval",
      reason: "Artist Content Studio collections are enabled by KeedoHub Admin for each workspace.",
    };
  }
  const hasPaidTier = params.effectiveTier === "pro" || params.effectiveTier === "premier";
  if (params.tierAccess === "pro" && !hasPaidTier) {
    return {
      unlocked: false,
      accessState: "upgrade_required",
      reason: "Upgrade to Pro or Premier to unlock this Artist Content Studio template.",
    };
  }
  return {
    unlocked: true,
    accessState: "available",
    reason: "Unlocked and ready to customize and export directly.",
  };
}

export function registerArtistContentStudioRoutes(
  apiRouter: Router,
  deps: ArtistContentStudioRouteDeps
) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    requireAdmin,
    isFullSystemAdmin,
    canEditWorkspaceContent,
  } = deps;

  // Canonical GET: 7 collections, 16 templates (10 migrated promo pack + 6 editorial), entitlement state, saved items
  apiRouter.get(
    "/workspaces/:workspaceId/content-studio",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const effectiveTier = resolveContentStudioEffectiveTier(wsId);
      const entitlements = db.getWorkspaceEntitlements(wsId, true);
      const access = normalizeEvergreenAccess(db.getWorkspaceEvergreenAccess(wsId));
      const dna = resolveWorkspaceDnaPalette(wsId);
      const isDemo = Boolean(
        wsId.startsWith("ws_demo_") || req.user?.email?.toLowerCase().endsWith("@keedohub.demo")
      );

      // Workspace-level direct studio access: approved via Admin studio toggle OR isolated demo workspace
      const adminApproved = access.engineApproved === true || isDemo;

      const templates = ARTIST_CONTENT_STUDIO_TEMPLATES.map((tpl) => {
        const check = isTemplateUnlocked({
          tierAccess: tpl.tierAccess,
          effectiveTier,
          adminApproved,
        });
        return {
          ...tpl,
          unlocked: check.unlocked,
          accessState: check.accessState,
          accessReason: check.reason,
        };
      });

      // Strictly return ONLY permanent content_studio items — NEVER release-owned assets
      const savedItems = db.getArtistContentStudioItems(wsId);
      const monthlySavesLimit =
        typeof (entitlements?.limits as any)?.contentStudioMonthlyLimit === "number"
          ? (entitlements!.limits as any).contentStudioMonthlyLimit
          : resolveMonthlySaveLimit(effectiveTier);
      const monthlySavesUsed = countSavesThisMonth(savedItems);

      res.json({
        success: true,
        effectiveTier,
        isDemo,
        monthlySavesUsed,
        monthlySavesLimit,
        studioAccess: {
          studioApproved: adminApproved,
          availableCount: templates.filter((t) => t.accessState === "available").length,
          upgradeCount: templates.filter((t) => t.accessState === "upgrade_required").length,
          lockedCount: templates.filter((t) => t.accessState === "locked_admin_approval").length,
        },
        artistPalette: {
          artistName: dna.artistName,
          genre: dna.genre,
          primaryHex: dna.primaryHex,
          accentHex: dna.accentHex,
          secondaryHex: dna.secondaryHex,
          bgHex: dna.bgHex,
        },
        collections: ARTIST_CONTENT_STUDIO_COLLECTIONS,
        templates,
        savedItems,
      });
    }
  );

  // Direct preview / download PNG render (no studio request required!)
  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/templates/:templateKey/render",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      try {
        const wsId = req.params.workspaceId;
        const tpl = getContentStudioTemplateByKey(req.params.templateKey);
        if (!tpl) {
          return res.status(404).json({ error: "Artist Content Studio template not found." });
        }

        const isPreview = req.body?.preview === true || req.query?.preview === "1";
        const download = req.body?.download === true || req.query?.download === "1";
        const effectiveTier = resolveContentStudioEffectiveTier(wsId);
        const access = normalizeEvergreenAccess(db.getWorkspaceEvergreenAccess(wsId));
        const isDemo = Boolean(
          wsId.startsWith("ws_demo_") || req.user?.email?.toLowerCase().endsWith("@keedohub.demo")
        );

        // Full downloads strictly enforce workspace Admin approval + Pro/Premier tier entitlement.
        // Gallery thumbnails (`preview: true`) render so artists can inspect the craft before unlocking.
        if (!isPreview) {
          const check = isTemplateUnlocked({
            tierAccess: tpl.tierAccess,
            effectiveTier,
            adminApproved: access.engineApproved === true || isDemo,
          });
          if (!check.unlocked) {
            return res.status(403).json({
              error: check.reason,
              code:
                check.accessState === "upgrade_required"
                  ? "MEMBERSHIP_UPGRADE_REQUIRED"
                  : "CONTENT_STUDIO_APPROVAL_REQUIRED",
              accessState: check.accessState,
            });
          }
        }

        const aspectRatio: ArtistContentStudioAspectRatio = VALID_RATIOS.has(req.body?.aspectRatio)
          ? req.body.aspectRatio
          : tpl.defaultAspectRatio;
        const themeMode: ArtistContentStudioThemeMode = VALID_THEMES.has(req.body?.themeMode)
          ? req.body.themeMode
          : "dna";
        const accentOverride =
          req.body?.accentHex && SAFE_HEX_RE.test(String(req.body.accentHex))
            ? String(req.body.accentHex).toUpperCase()
            : undefined;

        const rawFields = req.body?.customFields && typeof req.body.customFields === "object"
          ? req.body.customFields
          : {};
        const customFields: Record<string, string> = {};
        for (const f of tpl.editableFields) {
          if (rawFields[f.key] !== undefined) {
            customFields[f.key] = cleanField(rawFields[f.key], 180);
          }
        }

        const dna = resolveWorkspaceDnaPalette(wsId);
        const artistPhotoPath = resolveSafeLocalArtistPhoto(dna.photoUrl);

        const rendered = await renderArtistContentStudioTemplatePng({
          templateKey: tpl.key,
          artistName: dna.artistName,
          genre: dna.genre,
          aspectRatio,
          themeMode,
          dnaPalette: {
            primaryHex: dna.primaryHex,
            accentHex: dna.accentHex,
            secondaryHex: dna.secondaryHex,
            bgHex: dna.bgHex,
          },
          accentOverride,
          customFields,
          artistPhotoPath,
        });

        res.setHeader("Content-Type", "image/png");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, max-age=30");
        if (download) {
          const safeRatio = aspectRatio.replace(":", "x");
          res.setHeader(
            "Content-Disposition",
            `attachment; filename="${tpl.key}_${safeRatio}.png"`
          );
        }
        return res.send(rendered.buffer);
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || "Failed to render Artist Content Studio visual." });
      }
    }
  );

  // Save a customized permanent creation to the workspace's Artist Content Studio library (NO release link!)
  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/templates/:templateKey/save",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
        return res.status(403).json({ error: "You do not have permission to save Content Studio items." });
      }
      const legacyReleaseKey = detectReleaseLinkageInPayload(req.body);
      if (legacyReleaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Artist Content Studio items are strictly non-release and cannot include '${legacyReleaseKey}'. Use Release Campaign Kits for release rollout assets.`,
        });
      }
      const wsId = req.params.workspaceId;
      const tpl = getContentStudioTemplateByKey(req.params.templateKey);
      if (!tpl) {
        return res.status(404).json({ error: "Artist Content Studio template not found." });
      }

      const entitlements = db.getWorkspaceEntitlements(wsId, true);
      const effectiveTier = resolveContentStudioEffectiveTier(wsId);
      const access = normalizeEvergreenAccess(db.getWorkspaceEvergreenAccess(wsId));
      const isDemo = Boolean(
        wsId.startsWith("ws_demo_") || req.user?.email?.toLowerCase().endsWith("@keedohub.demo")
      );
      const check = isTemplateUnlocked({
        tierAccess: tpl.tierAccess,
        effectiveTier,
        adminApproved: access.engineApproved === true || isDemo,
      });
      if (!check.unlocked) {
        return res.status(403).json({
          error: check.reason,
          code:
            check.accessState === "upgrade_required"
              ? "MEMBERSHIP_UPGRADE_REQUIRED"
              : "CONTENT_STUDIO_APPROVAL_REQUIRED",
        });
      }

      const existingItems = db.getArtistContentStudioItems(wsId);
      const monthlySavesLimit =
        typeof (entitlements?.limits as any)?.contentStudioMonthlyLimit === "number"
          ? (entitlements!.limits as any).contentStudioMonthlyLimit
          : resolveMonthlySaveLimit(effectiveTier);
      const monthlySavesUsed = countSavesThisMonth(existingItems);
      if (monthlySavesLimit > 0 && monthlySavesUsed >= monthlySavesLimit) {
        return res.status(403).json({
          error: `Monthly Content Studio save allowance reached (${monthlySavesUsed}/${monthlySavesLimit}). ${effectiveTier === "pro" ? "Upgrade to Premier for 100 monthly creations." : "Limit resets next month."}`,
          code: "CONTENT_STUDIO_MONTHLY_LIMIT_REACHED",
          monthlySavesUsed,
          monthlySavesLimit,
        });
      }

      const aspectRatio: ArtistContentStudioAspectRatio = VALID_RATIOS.has(req.body?.aspectRatio)
        ? req.body.aspectRatio
        : tpl.defaultAspectRatio;
      const themeMode: ArtistContentStudioThemeMode = VALID_THEMES.has(req.body?.themeMode)
        ? req.body.themeMode
        : "dna";
      const accentHex =
        req.body?.accentHex && SAFE_HEX_RE.test(String(req.body.accentHex))
          ? String(req.body.accentHex).toUpperCase()
          : undefined;
      const rawFields = req.body?.customFields && typeof req.body.customFields === "object"
        ? req.body.customFields
        : {};
      const customFields: Record<string, string> = {};
      for (const f of tpl.editableFields) {
        if (rawFields[f.key] !== undefined) {
          customFields[f.key] = cleanField(rawFields[f.key], 180);
        }
      }

      const saved = db.createArtistContentStudioItem({
        workspaceId: wsId,
        templateKey: tpl.key,
        collectionId: tpl.collectionId,
        title: cleanField(req.body?.title || customFields.headline || tpl.title, 120),
        aspectRatio,
        themeMode,
        accentHex,
        customFields,
        caption: req.body?.caption ? cleanField(req.body.caption, 1200) : undefined,
        createdBy: String(req.user?.id || "artist"),
      });

      await db.flushPersistence();
      return res.status(201).json({ success: true, item: saved });
    }
  );

  // Delete a saved permanent Content Studio creation
  apiRouter.delete(
    "/workspaces/:workspaceId/content-studio/saved/:itemId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
        return res.status(403).json({ error: "You do not have permission to delete Content Studio items." });
      }
      const ok = db.deleteArtistContentStudioItem(req.params.workspaceId, req.params.itemId);
      if (!ok) {
        return res.status(404).json({ error: "Saved Content Studio item not found." });
      }
      await db.flushPersistence();
      return res.json({ success: true });
    }
  );

  // ===========================================================================
  // ARTIST CONTENT STUDIO 2.0 — PHASE 1 SAFE FOUNDATION ENDPOINTS
  // Strictly non-release (ownership: "content_studio"). Internal Admin notes,
  // rationale, cost, and production methods are never exposed to artists.
  // ===========================================================================

  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/foundation",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const requests = db.getArtistContentRequests(wsId);
      const visiblePlans = db
        .getArtistContentPlans(wsId)
        .filter((p) => p.artistVisible && p.status !== "draft");
      const visibleItems = db
        .getArtistContentItems(wsId)
        .filter((i) => i.artistVisible);
      const legacySavedItems = db.getArtistContentStudioItems(wsId);

      const approvedPhotos = getWorkspaceApprovedNonReleasePhotos(wsId).map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        source: p.source,
      }));

      const brainCtx = resolveCreativeBrainContext({ workspaceId: wsId });

      return res.json({
        success: true,
        ownershipScope: "content_studio",
        releaseCouplingAllowed: false,
        readiness: getContentStudioFoundationReadiness(),
        creativeIdentityStatus: brainCtx.identityState,
        creativeIdentityVersionNumber: brainCtx.approvedIdentityVersionNumber || null,
        pillars: CONTENT_STUDIO_PILLARS,
        contentFamilies: CONTENT_STUDIO_SIX_FAMILIES,
        initialFoundation: buildArtistContentFoundationSummary(visibleItems),
        visualFamilies: CONTENT_STUDIO_VISUAL_FAMILIES,
        platforms: CONTENT_STUDIO_PLATFORMS,
        goals: CONTENT_STUDIO_GOALS,
        submissionTypes: CONTENT_STUDIO_SUBMISSION_TYPES,
        approvedPhotos,
        statuses: CONTENT_STUDIO_ITEM_STATUSES.map(({ id, artistLabel, terminal }) => ({
          id,
          label: artistLabel,
          terminal: Boolean(terminal),
        })),
        counts: {
          requests: requests.length,
          openRequests: requests.filter((r) => !["completed", "archived", "cancelled"].includes(r.status)).length,
          publishedPlans: visiblePlans.length,
          contentItems: visibleItems.length,
          awaitingReview: visibleItems.filter((i) => i.status === "awaiting_artist_review").length,
          readyToPublish: visibleItems.filter((i) => i.status === "ready_to_publish").length,
          published: visibleItems.filter((i) => i.status === "published").length,
          legacySavedCreations: legacySavedItems.length,
        },
      });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/requests",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const requests = db
        .getArtistContentRequests(wsId)
        .map(serializeContentRequestForArtist);
      return res.json({ success: true, requests });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/requests",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({
          error: "You do not have permission to submit Content Studio requests.",
        });
      }

      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Artist Content Studio requests are strictly non-release and cannot include '${releaseKey}'. Use Release Campaign Kits for release rollout assets.`,
        });
      }

      const headerIdempotency = req.headers?.["idempotency-key"];
      const rawIdempotency = cleanField(
        headerIdempotency || req.body?.idempotencyKey || req.body?.clientRequestId || "",
        120
      );
      if (rawIdempotency) {
        const existingIdempotent = db
          .getArtistContentRequests(wsId)
          .find((r) => r.idempotencyKey === rawIdempotency);
        if (existingIdempotent) {
          return res.status(200).json({
            success: true,
            reused: true,
            request: serializeContentRequestForArtist(existingIdempotent),
          });
        }
      }

      const rawSubmissionType = req.body?.submissionType
        ? String(req.body.submissionType).trim()
        : "";
      const submissionType = rawSubmissionType && VALID_SUBMISSION_TYPES.has(rawSubmissionType as any)
        ? (rawSubmissionType as import("../../src/types").ContentStudioSubmissionType)
        : undefined;
      const submissionMeta = submissionType
        ? CONTENT_STUDIO_SUBMISSION_TYPES.find((t) => t.id === submissionType)
        : undefined;

      const artistPrompt = cleanField(
        req.body?.artistPrompt || req.body?.description || "",
        2000
      );
      const rawAttachmentsInput = Array.isArray(req.body?.referenceAttachments)
        ? req.body.referenceAttachments.slice(0, 4)
        : [];
      const minPromptLen = rawAttachmentsInput.length > 0 || submissionType ? 4 : 8;
      if (artistPrompt.length < minPromptLen) {
        return res.status(400).json({
          error: `Please tell us a little about what you would like us to create (at least ${minPromptLen} characters).`,
        });
      }
      if (req.body?.title !== undefined && cleanField(req.body.title, 140).length < 2) {
        return res.status(400).json({ error: "A content request title is required (at least 2 characters)." });
      }
      const fallbackTitle = cleanField(
        artistPrompt.split(/[.!?\n]/)[0] || submissionMeta?.label || artistPrompt,
        90
      );
      const title = cleanField(req.body?.title !== undefined ? req.body.title : fallbackTitle, 140);
      if (title.length < 2) {
        return res.status(400).json({ error: "A content request title is required." });
      }

      const rawGoal = String(req.body?.goal || submissionMeta?.defaultGoal || "stay_visible") as ContentStudioGoal;
      const goal: ContentStudioGoal = VALID_GOALS.has(rawGoal) ? rawGoal : "other";

      const rawPillar = req.body?.pillarId
        ? String(req.body.pillarId)
        : submissionMeta?.defaultPillarId || "";
      const pillarId: ContentStudioPillarId | undefined = rawPillar
        ? VALID_PILLAR_IDS.has(rawPillar as ContentStudioPillarId)
          ? (rawPillar as ContentStudioPillarId)
          : undefined
        : undefined;
      if (req.body?.pillarId && !pillarId) {
        return res.status(400).json({ error: "Unsupported content pillar." });
      }

      const rawVisual = req.body?.visualFamilyPreference ? String(req.body.visualFamilyPreference) : "";
      const visualFamilyPreference: ContentStudioVisualFamily | undefined = rawVisual
        ? VALID_VISUAL_FAMILIES.has(rawVisual as ContentStudioVisualFamily)
          ? (rawVisual as ContentStudioVisualFamily)
          : undefined
        : undefined;
      if (rawVisual && !visualFamilyPreference) {
        return res.status(400).json({ error: "Unsupported visual family preference." });
      }

      const targetPlatformsRaw: unknown[] = Array.isArray(req.body?.targetPlatforms)
        ? req.body.targetPlatforms
        : ["instagram"];
      const targetPlatforms: ContentStudioPlatform[] = Array.from(
        new Set<ContentStudioPlatform>(
          targetPlatformsRaw
            .map((p: unknown) => String(p || "").trim() as ContentStudioPlatform)
            .filter((p: ContentStudioPlatform) => VALID_PLATFORMS.has(p))
        )
      ).slice(0, 6);
      if (targetPlatforms.length === 0) {
        targetPlatforms.push("instagram");
      }

      const preferredRatiosRaw: unknown[] = Array.isArray(req.body?.preferredAspectRatios)
        ? req.body.preferredAspectRatios
        : submissionMeta?.defaultAspectRatios || ["4:5"];
      const preferredAspectRatios: ArtistContentStudioAspectRatio[] = Array.from(
        new Set<ArtistContentStudioAspectRatio>(
          preferredRatiosRaw
            .map((r: unknown) => String(r || "").trim() as ArtistContentStudioAspectRatio)
            .filter((r: ArtistContentStudioAspectRatio) => VALID_CONTENT_RATIOS.has(r))
        )
      );
      if (preferredAspectRatios.length === 0) {
        preferredAspectRatios.push("4:5");
      }

      const rawDate = req.body?.desiredPublishDate ? String(req.body.desiredPublishDate).trim() : "";
      if (rawDate && !ISO_DATE_RE.test(rawDate)) {
        return res.status(400).json({ error: "desiredPublishDate must use YYYY-MM-DD format." });
      }
      const rawDeadline = req.body?.deadlineDate ? String(req.body.deadlineDate).trim() : "";
      if (rawDeadline && !ISO_DATE_RE.test(rawDeadline)) {
        return res.status(400).json({ error: "deadlineDate must use YYYY-MM-DD format." });
      }

      const toneNotes = req.body?.toneNotes ? cleanField(req.body.toneNotes, 400) : undefined;
      const optionalMusicReference = req.body?.optionalMusicReference
        ? cleanField(req.body.optionalMusicReference, 160)
        : undefined;
      const additionalInstructions = req.body?.additionalInstructions
        ? cleanField(req.body.additionalInstructions, 600)
        : undefined;
      const likenessConsentGranted = req.body?.likenessConsentGranted === true;
      const artistMaterialsSummary = req.body?.artistMaterialsSummary
        ? cleanField(req.body.artistMaterialsSummary, 600)
        : undefined;

      const availablePhotoIds = new Set(
        getWorkspaceApprovedNonReleasePhotos(wsId).map((p) => p.id)
      );
      const approvedPhotoAssetIds: string[] = Array.isArray(req.body?.approvedPhotoAssetIds)
        ? Array.from(
            new Set(
              req.body.approvedPhotoAssetIds
                .map((id: unknown) => String(id || "").trim())
                .filter((id: string) => availablePhotoIds.has(id))
            )
          )
        : [];

      // Validate and privately persist optional uploaded reference images (PNG/JPEG/WEBP, max 4, max 10MB each)
      const nowIso = new Date().toISOString();
      const storedAttachments: import("../../src/types").ContentStudioReferenceAttachment[] = [];
      for (let i = 0; i < rawAttachmentsInput.length; i++) {
        const rawAtt = rawAttachmentsInput[i] || {};
        const rawDataUri = String(rawAtt.dataUri || rawAtt.dataUrl || "").trim();
        if (!rawDataUri) continue;
        const decoded = decodeCoverDataUri(rawDataUri);
        if (!decoded.ok) {
          const decodeFail = decoded as { ok: false; error: string };
          return res.status(400).json({
            error: `Reference upload ${i + 1}: ${decodeFail.error}`,
            code: "INVALID_REFERENCE_UPLOAD",
          });
        }
        const inspected = inspectCoverImageBuffer(decoded.buffer, {
          declaredMime: decoded.declaredMime,
          maxBytes: 10 * 1024 * 1024,
        });
        if (!inspected.ok || !inspected.ext || !inspected.mimeType || !inspected.width || !inspected.height) {
          return res.status(400).json({
            error:
              inspected.technicalErrors[0] ||
              `Reference upload ${i + 1} must be a valid PNG, JPEG, or WebP image under 10 MB.`,
            code: "INVALID_REFERENCE_UPLOAD",
          });
        }
        const attId = `csref_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        const storedFile = await storePrivateArtworkBufferDurable({
          workspaceId: wsId,
          projectId: attId,
          kind: "ref",
          ext: inspected.ext,
          buffer: decoded.buffer,
          contentType: inspected.mimeType,
        });
        const rawKind = String(rawAtt.kind || "photo");
        const attKind: import("../../src/types").ContentStudioReferenceAttachment["kind"] =
          rawKind === "artwork" || rawKind === "inspiration" || rawKind === "other" ? rawKind : "photo";
        const safeFileName =
          cleanField(rawAtt.fileName || `reference-${i + 1}.${inspected.ext}`, 100)
            .replace(/[^\w.\- ]+/g, "_") || `reference-${i + 1}.${inspected.ext}`;
        storedAttachments.push({
          id: attId,
          fileName: safeFileName,
          kind: attKind,
          mimeType: inspected.mimeType,
          sizeBytes: storedFile.sizeBytes,
          width: inspected.width,
          height: inspected.height,
          sha256: inspected.sha256 || storedFile.sha256,
          storageKey: storedFile.storageKey,
          uploadedAt: nowIso,
        });
      }

      const briefRes = await generateStructuredContentBrief({
        workspaceId: wsId,
        userId: String(req.user?.id || "artist"),
        title,
        artistPrompt: [artistPrompt, optionalMusicReference ? `Song reference: ${optionalMusicReference}` : "", additionalInstructions ? `Notes: ${additionalInstructions}` : ""]
          .filter(Boolean)
          .join("\n"),
        goal: req.body?.goal ? goal : submissionMeta?.defaultGoal,
        pillarId,
        visualFamilyPreference,
        targetPlatforms,
        preferredAspectRatios,
        likenessConsentGranted,
        toneNotes,
        requireLiveAi: false,
      });

      const structuredBrief = briefRes.ok ? briefRes.brief : undefined;
      const resolvedPillar = pillarId || structuredBrief?.pillarId;
      const resolvedVisual = visualFamilyPreference || structuredBrief?.visualFamily;
      const referenceCode = `KH-PRES-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Date.now().toString(36).slice(-2).toUpperCase()}`;

      // Explicit allowlist construction prevents mass assignment of status or internal Admin fields.
      const created = db.createArtistContentRequest({
        workspaceId: wsId,
        createdBy: String(req.user?.id || "artist"),
        title,
        artistPrompt,
        goal: structuredBrief?.objective || goal,
        pillarId: resolvedPillar,
        targetPlatforms,
        preferredAspectRatios,
        visualFamilyPreference: resolvedVisual,
        desiredPublishDate: rawDate || rawDeadline || undefined,
        toneNotes,
        status: "submitted",
        structuredBrief,
        likenessConsentGranted,
        approvedPhotoAssetIds,
        artistMaterialsSummary,
        idempotencyKey: rawIdempotency || undefined,
        referenceCode,
        submissionType,
        submissionTypeLabel: submissionMeta?.label || getSubmissionTypeLabel(submissionType),
        optionalMusicReference,
        deadlineDate: rawDeadline || undefined,
        additionalInstructions,
        referenceAttachments: storedAttachments.length > 0 ? storedAttachments : undefined,
        statusHistory: [
          {
            status: "submitted",
            label: "Received",
            actorRole: "artist",
            note: submissionMeta ? `${submissionMeta.label} submitted` : "Creative idea submitted",
            at: nowIso,
          },
        ],
        briefGenerationSource: briefRes.ok ? briefRes.source : "deterministic_fallback",
        briefModelUsed: briefRes.ok ? briefRes.modelUsed : undefined,
      });

      if (briefRes.ok) {
        db.createArtistContentGenerationUsage({
          workspaceId: wsId,
          userId: String(req.user?.id || "artist"),
          requestId: created.id,
          kind: "brief_generation",
          providerId:
            briefRes.source === "ai_openai"
              ? "openai"
              : briefRes.source === "ai_gemini"
              ? "google_gemini"
              : "deterministic_fallback",
          model: briefRes.modelUsed,
          inputTokens: briefRes.inputTokens,
          outputTokens: briefRes.outputTokens,
          estimatedCostUsd: briefRes.estimatedCostUsd,
        });
      }

      await db.flushPersistence();
      return res.status(201).json({
        success: true,
        confirmationMessage:
          "Your creative request has been received. Our Creative Department will review it and prepare the next steps.",
        request: serializeContentRequestForArtist(created),
      });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/requests/:requestId/attachments/:attachmentId/file",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, requestId, attachmentId } = req.params;
      const reqRec = db.getArtistContentRequestById(wsId, requestId);
      const att = reqRec?.referenceAttachments?.find((a) => a.id === attachmentId);
      if (!reqRec || !att || !att.storageKey) {
        return res.status(404).json({ error: "Reference attachment not found." });
      }
      const buf = await readPrivateArtworkBufferDurable(att.storageKey);
      if (!buf || buf.length === 0) {
        return res.status(404).json({ error: "Reference attachment file is unavailable." });
      }
      res.setHeader("Content-Type", att.mimeType || "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Content-Disposition", `inline; filename="${att.fileName.replace(/"/g, "")}"`);
      return res.send(buf);
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/requests/:requestId/brief/regenerate",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, requestId } = req.params;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({
          error: "You do not have permission to update Content Studio briefs.",
        });
      }

      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Artist Content Studio requests are strictly non-release and cannot include '${releaseKey}'.`,
        });
      }

      const existing = db.getArtistContentRequestById(wsId, requestId);
      if (!existing) {
        return res.status(404).json({ error: "Content Studio request not found." });
      }

      const likenessConsentGranted =
        req.body?.likenessConsentGranted !== undefined
          ? req.body.likenessConsentGranted === true
          : existing.likenessConsentGranted;
      const artistMaterialsSummary =
        req.body?.artistMaterialsSummary !== undefined
          ? cleanField(req.body.artistMaterialsSummary, 600)
          : existing.artistMaterialsSummary;
      const additionalPrompt = req.body?.additionalContext
        ? `${existing.artistPrompt} (${cleanField(req.body.additionalContext, 400)})`
        : existing.artistPrompt;

      const briefRes = await generateStructuredContentBrief({
        workspaceId: wsId,
        userId: String(req.user?.id || "artist"),
        requestId: existing.id,
        title: existing.title,
        artistPrompt: additionalPrompt,
        goal: existing.goal,
        pillarId: existing.pillarId,
        visualFamilyPreference: existing.visualFamilyPreference,
        targetPlatforms: existing.targetPlatforms,
        preferredAspectRatios: existing.preferredAspectRatios,
        likenessConsentGranted,
        toneNotes: existing.toneNotes,
        requireLiveAi: req.body?.requireLiveAi === true,
      });

      if (!briefRes.ok) {
        const briefFail = briefRes as { ok: false; status: number; code: string; error: string };
        await db.flushPersistence();
        return res.status(briefFail.status).json({ error: briefFail.error, code: briefFail.code });
      }

      const updated = db.updateArtistContentRequest(wsId, existing.id, {
        structuredBrief: briefRes.brief,
        likenessConsentGranted,
        artistMaterialsSummary,
        briefGenerationSource: briefRes.source,
        briefModelUsed: briefRes.modelUsed,
      });

      db.createArtistContentGenerationUsage({
        workspaceId: wsId,
        userId: String(req.user?.id || "artist"),
        requestId: existing.id,
        kind: "brief_generation",
        providerId:
          briefRes.source === "ai_openai"
            ? "openai"
            : briefRes.source === "ai_gemini"
            ? "google_gemini"
            : "deterministic_fallback",
        model: briefRes.modelUsed,
        inputTokens: briefRes.inputTokens,
        outputTokens: briefRes.outputTokens,
        estimatedCostUsd: briefRes.estimatedCostUsd,
      });

      await db.flushPersistence();
      return res.json({
        success: true,
        request: serializeContentRequestForArtist(updated || existing),
      });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/plans",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const plans = db
        .getArtistContentPlans(wsId)
        .filter((p) => p.artistVisible && p.status !== "draft")
        .map(serializeContentPlanForArtist);
      return res.json({ success: true, plans });
    }
  );

  // ---- Phase 2: Personalized Weekly Content Planner ----

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/planner/context",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const context = collectArtistPlannerContext(wsId);
      return res.json({
        success: true,
        context: {
          artistName: context.artistName,
          primaryGenre: context.primaryGenre,
          hasExplicitGenre: context.hasExplicitGenre,
          subgenres: context.subgenres,
          location: context.location,
          hasBio: context.hasBio,
          moodKeywords: context.moodKeywords,
          approvedPhotosCount: context.approvedPhotosCount,
          catalogTitles: context.catalogTitles,
          savedStudioCount: context.savedStudioCount,
          missingFields: context.missingFields,
        },
        formatOptions: Object.entries(CONTENT_FORMAT_LABELS).map(([id, label]) => ({
          id,
          label,
        })),
        currentWeekStart: getMondayIsoDate(),
      });
    }
  );

  // Artist Presence Studio 3.0: Unified proactive presence overview
  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/presence/overview",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const allowProactive =
        (req.query?.autoPrepare === "1" || req.query?.autoPrepare === "true") &&
        canEditWorkspaceContent(req.user!, wsId);
      const overview = buildPresenceWorkspaceOverview({
        workspaceId: wsId,
        actorUserId: String(req.user?.id || "artist"),
        allowProactivePrepare: allowProactive,
      });
      if (allowProactive) {
        await db.flushPersistence();
      }
      return res.json({ success: true, overview });
    }
  );

  // Artist Presence Studio 3.0: Generate or refresh Rolling 30-Day Programme (4 weekly plans)
  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/plans/programme-30d",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({
          error: "You do not have permission to prepare Rolling 30-Day Presence programmes.",
        });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Artist Presence Programme is strictly non-release and cannot include '${releaseKey}'.`,
        });
      }
      const rawStart = req.body?.startMonday ? String(req.body.startMonday).trim() : "";
      if (rawStart && !ISO_DATE_RE.test(rawStart)) {
        return res.status(400).json({ error: "startMonday must use YYYY-MM-DD format." });
      }
      const startMonday = getMondayIsoDate(rawStart || undefined);
      const postsPerWeek = Number(req.body?.postsPerWeek || 4);
      const resProg = generateRolling30DayProgramme({
        workspaceId: wsId,
        actorUserId: String(req.user?.id || "artist"),
        startMonday,
        postsPerWeek,
        proactivePrepared: Boolean(req.body?.proactivePrepared),
      });
      await db.flushPersistence();
      return res.json({
        success: true,
        programme: buildRolling30DaySummary(wsId, startMonday),
        weekPlans: resProg.weekPlans.map(serializeContentPlanForArtist),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/plans/generate",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({
          error: "You do not have permission to generate Content Studio plans.",
        });
      }

      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Weekly Content Planner is strictly non-release and cannot include '${releaseKey}'. Use Release Campaign Kits for release rollout assets.`,
        });
      }

      const rawWeek = req.body?.weekStartDate ? String(req.body.weekStartDate).trim() : "";
      if (rawWeek && !ISO_DATE_RE.test(rawWeek)) {
        return res.status(400).json({ error: "weekStartDate must use YYYY-MM-DD format." });
      }
      const weekStartDate = getMondayIsoDate(rawWeek || undefined);

      const rawGoal = req.body?.focusGoal ? String(req.body.focusGoal) : "stay_visible";
      const focusGoal: ContentStudioGoal = VALID_GOALS.has(rawGoal as ContentStudioGoal)
        ? (rawGoal as ContentStudioGoal)
        : "stay_visible";

      const rawDays = Number(req.body?.daysPerWeek || 4);
      const daysPerWeek = rawDays === 3 || rawDays === 5 ? rawDays : 4;
      const replaceExisting = req.body?.replaceExisting === true;

      const existingPlan = db
        .getArtistContentPlans(wsId)
        .find((p) => p.weekStartDate === weekStartDate && p.status !== "archived");

      if (existingPlan && !replaceExisting) {
        return res.status(200).json({
          success: true,
          reused: true,
          plan: serializeContentPlanForArtist(existingPlan),
        });
      }

      const nextSeed = existingPlan ? (existingPlan.variantSeed || 0) + 1 : 0;
      const { planInput, context } = generatePersonalizedWeeklyPlan({
        workspaceId: wsId,
        weekStartDate,
        focusGoal,
        daysPerWeek,
        variantSeed: nextSeed,
        createdBy: String(req.user?.id || "artist"),
      });

      let savedPlan;
      if (existingPlan && replaceExisting) {
        // Preserve already-accepted or artist-edited slots when regenerating the week
        const lockedSlots = existingPlan.slots.filter(
          (s) => s.decision === "accepted" || s.status === "requested" || Boolean(s.artistEditedAt)
        );
        const lockedDays = new Set(lockedSlots.map((s) => s.dayOfWeek));
        const mergedSlots = [
          ...lockedSlots,
          ...planInput.slots.filter((s) => !lockedDays.has(s.dayOfWeek)),
        ].sort((a, b) => a.dayOfWeek - b.dayOfWeek);

        savedPlan = db.updateArtistContentPlan(wsId, existingPlan.id, {
          title: planInput.title,
          focusSummary: planInput.focusSummary,
          focusGoal,
          variantSeed: nextSeed,
          slots: mergedSlots,
        });
      } else {
        savedPlan = db.createArtistContentPlan(planInput);
      }

      if (!savedPlan) {
        return res.status(500).json({ error: "Failed to persist weekly content plan." });
      }

      await db.flushPersistence();
      return res.status(existingPlan ? 200 : 201).json({
        success: true,
        reused: false,
        plan: serializeContentPlanForArtist(savedPlan),
        missingFields: context.missingFields,
      });
    }
  );

  apiRouter.patch(
    "/workspaces/:workspaceId/content-studio/v2/plans/:planId/slots/:slotId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, planId, slotId } = req.params;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({
          error: "You do not have permission to edit Content Studio plans.",
        });
      }

      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Planner slots are strictly non-release and cannot include '${releaseKey}'.`,
        });
      }

      const plan = db.getArtistContentPlanById(wsId, planId);
      if (!plan || !plan.artistVisible || plan.status === "draft") {
        return res.status(404).json({ error: "Weekly content plan not found." });
      }

      const slotIndex = plan.slots.findIndex((s) => s.id === slotId);
      if (slotIndex === -1) {
        return res.status(404).json({ error: "Plan suggestion slot not found." });
      }

      const current = plan.slots[slotIndex];
      const next: ArtistContentPlanSlot = { ...current };
      let editedByArtist = false;

      if (req.body?.title !== undefined) {
        const cleaned = cleanField(req.body.title, 140);
        if (!cleaned) return res.status(400).json({ error: "Slot title cannot be empty." });
        next.title = cleaned;
        editedByArtist = true;
      }
      if (req.body?.conceptSummary !== undefined) {
        next.conceptSummary = cleanField(req.body.conceptSummary, 600);
        editedByArtist = true;
      }
      if (req.body?.pillarId !== undefined) {
        const p = String(req.body.pillarId) as ContentStudioPillarId;
        if (!VALID_PILLAR_IDS.has(p)) {
          return res.status(400).json({ error: "Unsupported content pillar." });
        }
        next.pillarId = p;
        editedByArtist = true;
      }
      if (req.body?.objective !== undefined) {
        const g = String(req.body.objective) as ContentStudioGoal;
        if (!VALID_GOALS.has(g)) {
          return res.status(400).json({ error: "Unsupported content objective." });
        }
        next.objective = g;
        editedByArtist = true;
      }
      if (req.body?.contentFormat !== undefined) {
        const f = String(req.body.contentFormat) as ContentStudioFormat;
        if (!VALID_CONTENT_FORMATS.has(f)) {
          return res.status(400).json({ error: "Unsupported content format." });
        }
        next.contentFormat = f;
        editedByArtist = true;
      }
      if (req.body?.formatHint !== undefined) {
        const r = String(req.body.formatHint) as ArtistContentStudioAspectRatio;
        if (!VALID_CONTENT_RATIOS.has(r)) {
          return res.status(400).json({ error: "Unsupported aspect ratio." });
        }
        next.formatHint = r;
        editedByArtist = true;
      }
      if (Array.isArray(req.body?.targetPlatforms)) {
        const validPlats = Array.from(
          new Set<ContentStudioPlatform>(
            req.body.targetPlatforms
              .map((p: unknown) => String(p || "").trim() as ContentStudioPlatform)
              .filter((p: ContentStudioPlatform) => VALID_PLATFORMS.has(p))
          )
        ).slice(0, 6);
        if (validPlats.length > 0) {
          next.targetPlatforms = validPlats;
          editedByArtist = true;
        }
      }
      if (req.body?.recommendedDate !== undefined) {
        const d = String(req.body.recommendedDate || "").trim();
        if (d && !ISO_DATE_RE.test(d)) {
          return res.status(400).json({ error: "recommendedDate must use YYYY-MM-DD format." });
        }
        next.recommendedDate = d || undefined;
        editedByArtist = true;
      }
      if (req.body?.decision !== undefined) {
        const dec = String(req.body.decision);
        if (dec !== "pending" && dec !== "accepted" && dec !== "rejected") {
          return res.status(400).json({ error: "decision must be 'pending', 'accepted', or 'rejected'." });
        }
        next.decision = dec;
        if (dec === "rejected") {
          next.status = "skipped";
        } else if (dec === "accepted" && next.status === "skipped") {
          next.status = "planned";
        }
      }
      if (editedByArtist) {
        next.artistEditedAt = new Date().toISOString();
      }

      let createdRequest = null;
      if (req.body?.createRequest === true && !next.linkedRequestId) {
        const platforms = next.targetPlatforms.length > 0 ? next.targetPlatforms : (["instagram"] as ContentStudioPlatform[]);
        const ratios = [next.formatHint || ("4:5" as ArtistContentStudioAspectRatio)];
        const briefRes = await generateStructuredContentBrief({
          workspaceId: wsId,
          userId: String(req.user?.id || "artist"),
          title: next.title,
          artistPrompt: next.conceptSummary || next.title,
          goal: next.objective || "stay_visible",
          pillarId: next.pillarId,
          targetPlatforms: platforms,
          preferredAspectRatios: ratios,
          requireLiveAi: false,
        });
        const created = db.createArtistContentRequest({
          workspaceId: wsId,
          createdBy: String(req.user?.id || "artist"),
          title: next.title,
          artistPrompt: next.conceptSummary || next.title,
          goal: next.objective || "stay_visible",
          pillarId: next.pillarId,
          targetPlatforms: platforms,
          preferredAspectRatios: ratios,
          visualFamilyPreference: briefRes.ok ? briefRes.brief.visualFamily : undefined,
          desiredPublishDate: next.recommendedDate,
          status: "submitted",
          structuredBrief: briefRes.ok ? briefRes.brief : undefined,
          briefGenerationSource: briefRes.ok ? briefRes.source : "deterministic_fallback",
          briefModelUsed: briefRes.ok ? briefRes.modelUsed : undefined,
        });
        next.decision = "accepted";
        next.status = "requested";
        next.linkedRequestId = created.id;
        createdRequest = serializeContentRequestForArtist(created);
      }

      const nextSlots = [...plan.slots];
      nextSlots[slotIndex] = next;
      const updated = db.updateArtistContentPlan(wsId, plan.id, { slots: nextSlots });
      if (!updated) {
        return res.status(500).json({ error: "Failed to update weekly plan slot." });
      }

      await db.flushPersistence();
      return res.json({
        success: true,
        plan: serializeContentPlanForArtist(updated),
        ...(createdRequest ? { request: createdRequest } : {}),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/plans/:planId/slots/:slotId/regenerate",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, planId, slotId } = req.params;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({
          error: "You do not have permission to regenerate Content Studio suggestions.",
        });
      }

      const plan = db.getArtistContentPlanById(wsId, planId);
      if (!plan || !plan.artistVisible || plan.status === "draft") {
        return res.status(404).json({ error: "Weekly content plan not found." });
      }

      const replacement = regenerateSinglePlanSlot(plan, slotId);
      if (!replacement) {
        return res.status(404).json({ error: "Plan suggestion slot not found." });
      }

      const nextSlots = plan.slots.map((s) => (s.id === slotId ? replacement : s));
      const updated = db.updateArtistContentPlan(wsId, plan.id, { slots: nextSlots });
      if (!updated) {
        return res.status(500).json({ error: "Failed to save regenerated suggestion." });
      }

      await db.flushPersistence();
      return res.json({
        success: true,
        plan: serializeContentPlanForArtist(updated),
        slot: replacement,
      });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/items",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const visibleItems = db
        .getArtistContentItems(wsId)
        .filter((i) => i.artistVisible);

      const enrichedAll = visibleItems.map((item) => enrichContentItemForArtist(item, wsId));

      const q = cleanField(req.query?.q || "", 120).toLowerCase();
      const pillarFilter = req.query?.pillarId ? String(req.query.pillarId).trim() : "";
      const contentTypeFilter = req.query?.contentType ? String(req.query.contentType).trim() : "";
      const platformFilter = req.query?.platform ? String(req.query.platform).trim() : "";
      const statusFilter = req.query?.status ? String(req.query.status).trim() : "";
      const productionStatusFilter = req.query?.productionStatus ? String(req.query.productionStatus).trim() : "";
      const approvalStatusFilter = req.query?.approvalStatus ? String(req.query.approvalStatus).trim() : "";
      const contextScope = String(req.query?.contextScope || "all").trim();
      const dateFrom = req.query?.dateFrom && ISO_DATE_RE.test(String(req.query.dateFrom)) ? String(req.query.dateFrom) : "";
      const dateTo = req.query?.dateTo && ISO_DATE_RE.test(String(req.query.dateTo)) ? String(req.query.dateTo) : "";

      const filtered = enrichedAll.filter((item) => {
        if (contextScope === "release_context") {
          return false; // Content Studio items are strictly non-release; release context returned read-only separately
        }
        if (pillarFilter && item.pillarId !== pillarFilter) return false;
        if (contentTypeFilter) {
          const catMatch = (item.presenceCategory || "") === contentTypeFilter;
          const pillarMatch = item.pillarId === contentTypeFilter;
          const formatMatch = item.creativeBrief?.recommendedFormat === contentTypeFilter;
          if (!catMatch && !pillarMatch && !formatMatch) return false;
        }
        if (statusFilter && item.status !== statusFilter) return false;
        if (productionStatusFilter) {
          if (item.presenceStage !== productionStatusFilter && item.status !== productionStatusFilter) {
            return false;
          }
        }
        if (approvalStatusFilter && approvalStatusFilter !== "all") {
          if (approvalStatusFilter === "awaiting_approval" && item.status !== "awaiting_artist_review") {
            return false;
          }
          if (
            approvalStatusFilter === "approved" &&
            !["approved", "ready_to_publish", "published"].includes(item.status)
          ) {
            return false;
          }
          if (approvalStatusFilter === "revision_requested" && item.status !== "revision_requested") {
            return false;
          }
          if (approvalStatusFilter === "rejected" && item.artistDecision !== "rejected") {
            return false;
          }
        }
        if (platformFilter && !item.targetPlatforms.includes(platformFilter as ContentStudioPlatform)) {
          return false;
        }
        if (dateFrom || dateTo) {
          const itemDate = (item.publishedAt || item.scheduledPublishDate || item.createdAt || "").slice(0, 10);
          if (dateFrom && (!itemDate || itemDate < dateFrom)) return false;
          if (dateTo && (!itemDate || itemDate > dateTo)) return false;
        }
        if (q) {
          const haystack = [
            item.title,
            item.conceptSummary,
            item.captionDraft || "",
            item.pillarLabel,
            item.visualFamilyLabel || "",
            item.sourceRequest?.artistPrompt || "",
            ...(item.hashtags || []),
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });

      const sortMode = String(req.query?.sort || "updated_desc").trim();
      const sorted = [...filtered].sort((a, b) => {
        if (sortMode === "updated_asc") {
          return (a.updatedAt || a.createdAt).localeCompare(b.updatedAt || b.createdAt);
        }
        if (sortMode === "scheduled_asc") {
          const da = a.scheduledPublishDate || "9999-12-31";
          const dbDate = b.scheduledPublishDate || "9999-12-31";
          return da.localeCompare(dbDate) || (b.updatedAt || "").localeCompare(a.updatedAt || "");
        }
        if (sortMode === "title_asc") {
          return (a.title || "").localeCompare(b.title || "");
        }
        return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
      });

      const legacySavedItems =
        contextScope === "release_context"
          ? []
          : db.getArtistContentStudioItems(wsId).filter((s) => {
              if (s.ownership !== "content_studio") return false;
              if (q && !`${s.title} ${s.caption || ""} ${s.collectionId}`.toLowerCase().includes(q)) {
                return false;
              }
              return true;
            });

      const readOnlyReleaseContext =
        contextScope === "release_context" || contextScope === "all"
          ? (db.getReleases(wsId) || [])
              .filter((r: any) => ["released", "live", "published"].includes(String(r?.status || "").toLowerCase()) || r?.publicEnabled)
              .map((r: any) => ({
                id: String(r.id),
                title: String(r.title || "Released Track"),
                status: String(r.status || "released"),
                releaseDate: r.releaseDate || undefined,
                readOnly: true as const,
              }))
          : [];

      return res.json({
        success: true,
        items: sorted,
        legacySavedItems,
        readOnlyReleaseContext,
        totalItemsCount: enrichedAll.length,
        filteredCount: sorted.length,
        sort: sortMode,
        insights: computeContentStudioWorkflowInsights(wsId),
        publishingReadiness: getFutureSocialIntegrationReadiness(),
      });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/items/:itemId/quality-gate",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item || !item.artistVisible) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }
      const qualityGate = evaluatePresenceQualityGate({ workspaceId: wsId, item });
      return res.json({ success: true, qualityGate });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/items/:itemId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item || !item.artistVisible) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }
      return res.json({
        success: true,
        item: enrichContentItemForArtist(item, wsId),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/items",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({ error: "You do not have permission to save Content Studio ideas." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Artist Content Studio items are strictly non-release and cannot include '${releaseKey}'.`,
        });
      }

      const title = cleanField(req.body?.title, 140);
      if (title.length < 2) {
        return res.status(400).json({ error: "Content item title is required (at least 2 characters)." });
      }
      const conceptSummary = cleanField(req.body?.conceptSummary || req.body?.notes || title, 1200);
      const rawPillar = String(req.body?.pillarId || "identity_story") as ContentStudioPillarId;
      if (!VALID_PILLAR_IDS.has(rawPillar)) {
        return res.status(400).json({ error: "Unsupported content pillar." });
      }

      const rawFamily = req.body?.visualFamily ? String(req.body.visualFamily) : "";
      const visualFamily: ContentStudioVisualFamily | undefined = rawFamily
        ? VALID_VISUAL_FAMILIES.has(rawFamily as ContentStudioVisualFamily)
          ? (rawFamily as ContentStudioVisualFamily)
          : undefined
        : undefined;
      if (rawFamily && !visualFamily) {
        return res.status(400).json({ error: "Unsupported visualFamily." });
      }

      const targetPlatformsRaw: unknown[] = Array.isArray(req.body?.targetPlatforms)
        ? req.body.targetPlatforms
        : ["instagram"];
      const targetPlatforms: ContentStudioPlatform[] = Array.from(
        new Set<ContentStudioPlatform>(
          targetPlatformsRaw
            .map((p) => String(p || "").trim() as ContentStudioPlatform)
            .filter((p) => VALID_PLATFORMS.has(p))
        )
      );
      if (targetPlatforms.length === 0) targetPlatforms.push("instagram");

      const ratiosRaw: unknown[] = Array.isArray(req.body?.aspectRatios) ? req.body.aspectRatios : ["4:5"];
      const aspectRatios: ArtistContentStudioAspectRatio[] = Array.from(
        new Set<ArtistContentStudioAspectRatio>(
          ratiosRaw
            .map((r) => String(r || "").trim() as ArtistContentStudioAspectRatio)
            .filter((r) => VALID_CONTENT_RATIOS.has(r))
        )
      );
      if (aspectRatios.length === 0) aspectRatios.push("4:5");

      const rawDate = req.body?.scheduledPublishDate ? String(req.body.scheduledPublishDate).trim() : "";
      if (rawDate && !ISO_DATE_RE.test(rawDate)) {
        return res.status(400).json({ error: "scheduledPublishDate must use YYYY-MM-DD format." });
      }

      const created = db.createArtistContentItem({
        workspaceId: wsId,
        title,
        conceptSummary,
        pillarId: rawPillar,
        visualFamily,
        status: "idea",
        artistVisible: true,
        targetPlatforms,
        aspectRatios,
        captionDraft: req.body?.captionDraft ? cleanField(req.body.captionDraft, 1500) : undefined,
        ctaText: req.body?.ctaText ? cleanField(req.body.ctaText, 120) : undefined,
        scheduledPublishDate: rawDate || undefined,
        currentAssetIds: [],
        createdBy: String(req.user?.id || "artist"),
      });

      await db.flushPersistence();
      return res.status(201).json({
        success: true,
        item: enrichContentItemForArtist(created, wsId),
        insights: computeContentStudioWorkflowInsights(wsId),
      });
    }
  );

  apiRouter.patch(
    "/workspaces/:workspaceId/content-studio/v2/items/:itemId/status",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, itemId } = req.params;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({ error: "You do not have permission to update Content Studio item status." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Studio status updates cannot include '${releaseKey}'.`,
        });
      }

      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item || !item.artistVisible) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      const targetStatus = String(req.body?.status || "").trim() as ContentStudioItemStatus;
      if (!VALID_ITEM_STATUSES.has(targetStatus)) {
        return res.status(400).json({ error: "Unsupported Content Studio item status." });
      }
      if (targetStatus === "published") {
        return res.status(400).json({
          code: "EXPLICIT_PUBLICATION_CONFIRMATION_REQUIRED",
          error: "Use the manual publishing confirmation flow (mark-published) with a destination platform to record published posts.",
        });
      }
      if (!canTransitionContentItemStatus(item.status, targetStatus)) {
        return res.status(409).json({
          code: "INVALID_CONTENT_STATUS_TRANSITION",
          error: `Cannot move Content Studio item from '${item.status}' to '${targetStatus}'.`,
        });
      }

      const now = new Date().toISOString();
      const patch: Partial<ArtistContentItemRecord> = { status: targetStatus };
      if (targetStatus === "ready_to_publish" && !item.readyToPublishAt) {
        patch.readyToPublishAt = now;
      }

      const updated = db.updateArtistContentItem(wsId, item.id, patch);
      await db.flushPersistence();

      return res.json({
        success: true,
        item: enrichContentItemForArtist(updated || { ...item, ...patch }, wsId),
        insights: computeContentStudioWorkflowInsights(wsId),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/items/:itemId/validate-platform",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item || !item.artistVisible) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }
      const platformRaw = String(req.body?.platform || item.targetPlatforms[0] || "instagram").trim() as ContentStudioPlatform;
      if (!VALID_PLATFORMS.has(platformRaw)) {
        return res.status(400).json({ error: "Unsupported destination platform." });
      }
      const verifiedAssets = getVerifiedVisibleAssetsForItem(db.getArtistContentAssets(wsId, item.id));
      const dna = (db.getArtistDNA(wsId) || {}) as Record<string, any>;
      const artistName = String(dna?.stageName || dna?.artistName || db.getWorkspaceById(wsId)?.name || "Artist");

      const validation = validateItemForPlatformPublish({
        item,
        verifiedVisibleAssets: verifiedAssets,
        platform: platformRaw,
        artistName,
      });

      return res.json({ success: true, validation });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/insights",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      return res.json({
        success: true,
        insights: computeContentStudioWorkflowInsights(wsId),
        publishingReadiness: getFutureSocialIntegrationReadiness(),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/items/:itemId/review",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, itemId } = req.params;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({
          error: "You do not have permission to review Content Studio deliverables.",
        });
      }

      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Studio reviews cannot include '${releaseKey}'.`,
        });
      }

      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item || !item.artistVisible) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      const decision = String(req.body?.decision || "").trim();
      if (decision !== "approved" && decision !== "revision_requested" && decision !== "rejected") {
        return res.status(400).json({
          error: "decision must be 'approved', 'revision_requested', or 'rejected'.",
        });
      }

      const note = cleanField(req.body?.note || req.body?.reason || "", 1200);
      if ((decision === "revision_requested" || decision === "rejected") && note.length < 3) {
        return res.status(400).json({
          error:
            decision === "revision_requested"
              ? "Please explain what changes you would like (at least 3 characters)."
              : "Please explain why this concept is not suitable (at least 3 characters).",
        });
      }

      const now = new Date().toISOString();
      const userId = String(req.user?.id || "artist");

      let targetStatus = item.status;
      const patch: Partial<ArtistContentItemRecord> = {
        artistDecision: decision,
      };

      if (decision === "revision_requested") {
        if (!canTransitionContentItemStatus(item.status, "revision_requested") && item.status !== "revision_requested") {
          return res.status(409).json({
            error: `Cannot request revisions while item is in '${item.status}' state.`,
          });
        }
        targetStatus = "revision_requested";
        patch.status = "revision_requested";
      } else if (decision === "rejected") {
        targetStatus = "archived";
        patch.status = "archived";
        patch.rejectedAt = now;
        patch.rejectedBy = userId;
        patch.rejectionReason = note;
      } else {
        // approved
        const readyToPublish = req.body?.readyToPublish === true;
        targetStatus = readyToPublish ? "ready_to_publish" : "approved";
        if (
          item.status !== targetStatus &&
          !canTransitionContentItemStatus(item.status, "approved") &&
          item.status !== "approved"
        ) {
          return res.status(409).json({
            error: `Cannot approve item from '${item.status}' state.`,
          });
        }
        patch.status = targetStatus;
        patch.approvedAt = now;
        patch.approvedBy = userId;
        if (readyToPublish) {
          patch.readyToPublishAt = now;
        }
      }

      const approval = db.createArtistContentApproval({
        workspaceId: wsId,
        contentItemId: item.id,
        decision,
        note: note || undefined,
        decidedBy: userId,
        decidedAt: now,
      });

      let revision = null;
      if (decision === "revision_requested") {
        revision = db.createArtistContentRevision({
          workspaceId: wsId,
          contentItemId: item.id,
          requestedBy: userId,
          requestedByRole: "artist",
          message: note,
          status: "open",
        });
        if (item.requestId) {
          const reqRec = db.getArtistContentRequestById(wsId, item.requestId);
          const nextHistory = [
            ...(reqRec?.statusHistory || []),
            {
              status: "revision_requested" as const,
              label: formatRequestStatusForArtist("revision_requested"),
              actorRole: "artist" as const,
              note: note || "Artist requested changes",
              at: now,
            },
          ].slice(-30);
          db.updateArtistContentRequest(wsId, item.requestId, {
            status: "revision_requested",
            statusHistory: nextHistory,
          });
        }
      } else if (decision === "rejected" && item.requestId) {
        const reqRec = db.getArtistContentRequestById(wsId, item.requestId);
        const nextHistory = [
          ...(reqRec?.statusHistory || []),
          {
            status: "cancelled" as const,
            label: formatRequestStatusForArtist("cancelled"),
            actorRole: "artist" as const,
            note: note || "Rejected by artist",
            at: now,
          },
        ].slice(-30);
        db.updateArtistContentRequest(wsId, item.requestId, {
          status: "cancelled",
          statusHistory: nextHistory,
        });
      } else if (decision === "approved" && item.requestId) {
        const reqRec = db.getArtistContentRequestById(wsId, item.requestId);
        const nextStatus = targetStatus === "ready_to_publish" ? "completed" : "approved";
        const nextHistory = [
          ...(reqRec?.statusHistory || []),
          {
            status: nextStatus as import("../../src/types").ContentStudioRequestStatus,
            label: formatRequestStatusForArtist(nextStatus),
            actorRole: "artist" as const,
            note: note || (targetStatus === "ready_to_publish" ? "Approved & ready to publish" : "Approved by artist"),
            at: now,
          },
        ].slice(-30);
        db.updateArtistContentRequest(wsId, item.requestId, {
          status: nextStatus,
          statusHistory: nextHistory,
        });
      }

      const updated = db.updateArtistContentItem(wsId, item.id, patch);
      const effectiveItem = updated || { ...item, ...patch };
      const memoryFeedback = recordPresenceFeedbackSignal({
        workspaceId: wsId,
        userId,
        item: effectiveItem,
        decision: decision as "approved" | "revision_requested" | "rejected",
        note,
      });
      syncPresenceItemToWorkDesk({
        workspaceId: wsId,
        item: effectiveItem,
        actorUserId: userId,
        action:
          decision === "approved"
            ? "approved"
            : decision === "revision_requested"
            ? "revision_requested"
            : "rejected",
      });
      await db.flushPersistence();

      return res.json({
        success: true,
        item: serializeContentItemForArtist(effectiveItem),
        approval,
        memoryFeedback: {
          memoryId: memoryFeedback.memoryItem.id,
          evidenceCount: memoryFeedback.evidenceCount,
          activated: memoryFeedback.activated,
        },
        ...(revision ? { revision } : {}),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/items/:itemId/mark-published",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, itemId } = req.params;
      if (!canEditWorkspaceContent(req.user!, wsId)) {
        return res.status(403).json({ error: "You do not have permission to update publication status." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Publication records cannot include '${releaseKey}'.`,
        });
      }

      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item || !item.artistVisible) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }
      if (
        item.status !== "approved" &&
        item.status !== "ready_to_publish" &&
        item.status !== "published"
      ) {
        return res.status(409).json({
          code: "APPROVAL_REQUIRED_BEFORE_PUBLISH",
          error: `Content must be approved before recording it as posted (currently '${item.status}').`,
        });
      }

      const rawPlatform = req.body?.platform
        ? String(req.body.platform).trim()
        : item.targetPlatforms[0] || "instagram";
      if (!VALID_PLATFORMS.has(rawPlatform as ContentStudioPlatform)) {
        return res.status(400).json({ error: "Unsupported publishing platform." });
      }
      const platform = rawPlatform as ContentStudioPlatform;

      let publishedAt = new Date().toISOString();
      const rawDateInput = req.body?.publishedDate || req.body?.publishedAt;
      if (rawDateInput !== undefined && String(rawDateInput).trim() !== "") {
        const s = String(rawDateInput).trim();
        if (ISO_DATE_RE.test(s)) {
          publishedAt = `${s}T12:00:00.000Z`;
        } else {
          const parsed = new Date(s);
          if (Number.isNaN(parsed.getTime())) {
            return res.status(400).json({ error: "Invalid publishing date. Use YYYY-MM-DD format." });
          }
          publishedAt = parsed.toISOString();
        }
      }

      const rawPostUrl = req.body?.postUrl ? cleanField(req.body.postUrl, 300) : "";
      if (rawPostUrl && !/^https?:\/\/\S+$/i.test(rawPostUrl)) {
        return res.status(400).json({ error: "Optional post link must begin with http:// or https://." });
      }
      const postUrl = rawPostUrl || undefined;
      const notes = req.body?.notes ? cleanField(req.body.notes, 400) : undefined;

      const visibleAssets = getVerifiedVisibleAssetsForItem(db.getArtistContentAssets(wsId, item.id));
      let matchedAssetId: string | undefined;
      let matchedAspectRatio: ArtistContentStudioAspectRatio | undefined;
      if (req.body?.assetId) {
        const foundAsset = visibleAssets.find((a) => a.id === String(req.body.assetId));
        if (foundAsset) {
          matchedAssetId = foundAsset.id;
          matchedAspectRatio = foundAsset.aspectRatio;
        }
      }
      if (!matchedAspectRatio && req.body?.aspectRatio && VALID_CONTENT_RATIOS.has(req.body.aspectRatio)) {
        matchedAspectRatio = req.body.aspectRatio;
      }

      const pub = db.createArtistContentPublication({
        workspaceId: wsId,
        contentItemId: item.id,
        platform,
        source: "artist_manual",
        assetId: matchedAssetId,
        aspectRatio: matchedAspectRatio,
        postUrl,
        notes,
        publishedAt,
        recordedBy: String(req.user?.id || "artist"),
      });

      const updated = db.updateArtistContentItem(wsId, item.id, {
        status: "published",
        publishedAt: item.publishedAt || publishedAt,
        readyToPublishAt: item.readyToPublishAt || publishedAt,
      });

      await db.flushPersistence();
      return res.json({
        success: true,
        publication: pub,
        item: enrichContentItemForArtist(updated || item, wsId),
        insights: computeContentStudioWorkflowInsights(wsId),
      });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/assets/:assetId/file",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const { workspaceId: wsId, assetId } = req.params;
      const asset = db.getArtistContentAssetById(wsId, assetId);
      if (!asset || !asset.artistVisible) {
        return res.status(404).json({ error: "Content Studio asset not found." });
      }
      const item = db.getArtistContentItemById(wsId, asset.contentItemId);
      if (!item || !item.artistVisible) {
        return res.status(404).json({ error: "Content Studio asset is not yet delivered." });
      }

      const buf = await readPrivateArtworkBufferDurable(asset.storageKey);
      if (!buf || buf.length === 0) {
        return res.status(404).json({ error: "Content Studio asset file is unavailable." });
      }

      const ext = asset.mimeType === "image/jpeg" ? "jpg" : asset.mimeType === "image/webp" ? "webp" : "png";
      const safeTitle = String(item.title || "keedohub-studio")
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48) || "keedohub-studio";

      const isDownload = req.query?.download === "1" || req.query?.download === "true";
      const thumbVariant = !isDownload ? parseThumbnailVariant(req.query as Record<string, unknown>) : null;
      if (thumbVariant) {
        const derived = await generateThumbnailDerivative({
          sourceBuffer: buf,
          sourceMimeType: asset.mimeType || "image/png",
          cacheKey: `cs2:${wsId}:${asset.storageKey}`,
          variant: thumbVariant,
        });
        const outExt = derived.isDerivative ? "jpg" : ext;
        res.setHeader("Content-Type", derived.mimeType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, max-age=600");
        res.setHeader("X-KH-Image-Variant", thumbVariant);
        res.setHeader("X-KH-Thumb-Derived", String(derived.isDerivative));
        res.setHeader("Content-Disposition", `inline; filename="${safeTitle}-v${asset.version}.${outExt}"`);
        return res.send(derived.buffer);
      }

      res.setHeader("Content-Type", asset.mimeType || "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      if (isDownload) {
        res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}-v${asset.version}.${ext}"`);
      } else {
        res.setHeader("Content-Disposition", `inline; filename="${safeTitle}-v${asset.version}.${ext}"`);
      }
      return res.send(buf);
    }
  );

  // Admin HQ read-only overview (strictly full admins; support denied access to internal studio queues)
  apiRouter.get(
    "/admin/content-studio/v2/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const requests = db.getArtistContentRequests();
      const plans = db.getArtistContentPlans();
      const items = db.getArtistContentItems();
      const revisions = db.getArtistContentRevisions();
      const approvals = db.getArtistContentApprovals();
      const publications = db.getArtistContentPublications();
      const usage = db.getArtistContentGenerationUsage();
      const totalEstimatedCostUsd = usage
        .filter((u) => u.kind !== "failure")
        .reduce((sum, u) => sum + Number(u.estimatedCostUsd || 0), 0);

      return res.json({
        success: true,
        readiness: getContentStudioFoundationReadiness(),
        totals: {
          requests: requests.length,
          submittedRequests: requests.filter((r) => r.status === "submitted").length,
          plans: plans.length,
          items: items.length,
          ideas: items.filter((i) => i.status === "idea").length,
          inProduction: items.filter((i) => i.status === "in_production").length,
          awaitingArtistReview: items.filter((i) => i.status === "awaiting_artist_review").length,
          revisionRequested: items.filter((i) => i.status === "revision_requested").length,
          approved: items.filter((i) => i.status === "approved").length,
          readyToPublish: items.filter((i) => i.status === "ready_to_publish").length,
          published: items.filter((i) => i.status === "published").length,
          archived: items.filter((i) => i.status === "archived").length,
          openRevisions: revisions.filter((r) => r.status === "open").length,
          totalPublications: publications.length,
          usageRecords: usage.length,
          totalEstimatedCostUsd: Number(totalEstimatedCostUsd.toFixed(4)),
        },
        recentRequests: requests.slice(0, 25),
        recentPublications: publications.slice(0, 25),
        recentApprovals: approvals.slice(0, 25),
      });
    }
  );

  // Admin HQ workspace inspection including internal notes/rationale (full admins only)
  apiRouter.get(
    "/admin/content-studio/v2/workspaces/:workspaceId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const wsId = req.params.workspaceId;
      const ws = db.getWorkspaceById(wsId);
      if (!ws) {
        return res.status(404).json({ error: "Workspace not found." });
      }

      const plannerCtx = collectArtistPlannerContext(wsId);
      const brainCtx = resolveCreativeBrainContext({ workspaceId: wsId });
      const approvedPhotos = getWorkspaceApprovedNonReleasePhotos(wsId).map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        source: p.source,
        hasLocalBuffer: Boolean(p.localPath),
      }));

      return res.json({
        success: true,
        workspace: { id: ws.id, name: ws.name, identityType: ws.identityType },
        artistDna: {
          artistName: plannerCtx.artistName,
          primaryGenre: plannerCtx.primaryGenre,
          subgenres: plannerCtx.subgenres,
          location: plannerCtx.location,
          hasBio: plannerCtx.hasBio,
          bioPreview: plannerCtx.bioPreview,
          moodKeywords: plannerCtx.moodKeywords,
          catalogTitles: plannerCtx.catalogTitles,
        },
        creativeBrainContext: {
          identityState: brainCtx.identityState,
          pendingIdentityNotice: brainCtx.pendingIdentityNotice,
          approvedIdentityVersionId: brainCtx.approvedIdentityVersionId || null,
          approvedIdentityVersionNumber: brainCtx.approvedIdentityVersionNumber || null,
          approvedIdentityDirectionName: brainCtx.approvedIdentityDirectionName || null,
          palette: brainCtx.palette,
          typographyPreference: brainCtx.typographyPreference,
          preferredVisualFamilies: brainCtx.preferredVisualFamilies,
          photographyTreatment: brainCtx.photographyTreatment || null,
          imageryRules: brainCtx.imageryRules,
          avoidRules: brainCtx.avoidRules,
        },
        aiConfig: db.getContentStudioAiConfig(),
        approvedPhotos,
        aiUsageSummary: getWorkspaceDailyAiUsageSummary(wsId),
        workflowInsights: computeContentStudioWorkflowInsights(wsId),
        platformDestinations: PLATFORM_DESTINATIONS,
        designDna: KEEDOHUB_DESIGN_DNA,
        legacyTemplates: ARTIST_CONTENT_STUDIO_TEMPLATES.map((t) => ({
          key: t.key,
          title: t.title,
          collectionId: t.collectionId,
        })),
        requests: db.getArtistContentRequests(wsId),
        plans: db.getArtistContentPlans(wsId),
        items: db.getArtistContentItems(wsId),
        assets: db.getArtistContentAssets(wsId),
        revisions: db.getArtistContentRevisions(wsId),
        approvals: db.getArtistContentApprovals(wsId),
        publications: db.getArtistContentPublications(wsId),
        usage: db.getArtistContentGenerationUsage(wsId),
        legacySavedCreationsCount: db.getArtistContentStudioItems(wsId).length,
        learnedMemory: getLearnedPresencePreferences(wsId),
        rolling30DayProgramme: buildRolling30DaySummary(wsId),
      });
    }
  );

  // Admin HQ: Artist Presence Studio operations overview (programmes, missing coverage, QC blockers, memory)
  apiRouter.get(
    "/admin/content-studio/v2/presence/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      return res.json({
        success: true,
        presenceOverview: buildAdminPresenceOverview(),
      });
    }
  );

  // Admin HQ: Prepare Rolling 30-Day Presence Programme for an artist workspace
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/programme/prepare",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const wsId = req.params.workspaceId;
      const ws = db.getWorkspaceById(wsId);
      if (!ws || ws.identityType !== "artist") {
        return res.status(404).json({ error: "Artist workspace not found." });
      }
      const startMonday = getMondayIsoDate(req.body?.startMonday || undefined);
      const postsPerWeek = Number(req.body?.postsPerWeek || 4);
      const resProg = generateRolling30DayProgramme({
        workspaceId: wsId,
        actorUserId: String(req.user?.id || "admin"),
        startMonday,
        postsPerWeek,
        proactivePrepared: true,
      });
      await db.flushPersistence();
      return res.json({
        success: true,
        programme: buildRolling30DaySummary(wsId, startMonday),
        weekPlansCount: resProg.weekPlans.length,
      });
    }
  );

  // Admin HQ: Correct, supersede, or archive learned Artist Presence Memory rules
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/memory/correct",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const wsId = req.params.workspaceId;
      const ws = db.getWorkspaceById(wsId);
      if (!ws) {
        return res.status(404).json({ error: "Workspace not found." });
      }
      const archiveOnly = req.body?.archiveOnly === true;
      const title = cleanField(req.body?.title || "", 120);
      const content = cleanField(req.body?.content || "", 480);
      if (!archiveOnly && content.length < 4) {
        return res.status(400).json({ error: "Memory direction content must be at least 4 characters." });
      }
      const result = adminOverridePresenceMemory({
        workspaceId: wsId,
        adminUserId: String(req.user?.id || "admin"),
        title: title || "Admin Presence Direction",
        content,
        category: req.body?.category,
        supersedesMemoryId: req.body?.supersedesMemoryId ? String(req.body.supersedesMemoryId) : undefined,
        archiveOnly,
      });
      await db.flushPersistence();
      return res.json({
        success: true,
        ...result,
        learnedMemory: getLearnedPresencePreferences(wsId),
      });
    }
  );

  // Admin HQ: AI Usage & Budget Governance Config + Creative Brain Element Library Catalog
  apiRouter.get(
    "/admin/content-studio/v2/ai-config",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      return res.json({
        success: true,
        aiConfig: db.getContentStudioAiConfig(),
        geminiSummary: getGeminiProviderSummary(),
        visualFamilies: CONTENT_STUDIO_VISUAL_FAMILIES,
        layoutStructures: ALL_LAYOUT_STRUCTURES,
        elementCatalog: getElementCatalogGrouped(),
        platformDestinations: PLATFORM_DESTINATIONS,
        designDna: KEEDOHUB_DESIGN_DNA,
      });
    }
  );

  apiRouter.put(
    "/admin/content-studio/v2/ai-config",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const body = req.body || {};
      const updates: Record<string, any> = {};
      if (body.aiEnabled !== undefined) updates.aiEnabled = Boolean(body.aiEnabled);
      if (body.textGenerationEnabled !== undefined) {
        updates.textGenerationEnabled = Boolean(body.textGenerationEnabled);
      }
      if (body.imageGenerationEnabled !== undefined) {
        updates.imageGenerationEnabled = Boolean(body.imageGenerationEnabled);
      }
      if (body.dailyRunLimitPerWorkspace !== undefined) {
        const limit = Number(body.dailyRunLimitPerWorkspace);
        if (!Number.isFinite(limit) || limit < 0 || limit > 500) {
          return res.status(400).json({ error: "dailyRunLimitPerWorkspace must be between 0 and 500." });
        }
        updates.dailyRunLimitPerWorkspace = Math.floor(limit);
      }
      if (body.dailyCostCapUsd !== undefined) {
        const cap = Number(body.dailyCostCapUsd);
        if (!Number.isFinite(cap) || cap < 0 || cap > 500) {
          return res.status(400).json({ error: "dailyCostCapUsd must be between 0 and 500." });
        }
        updates.dailyCostCapUsd = Number(cap.toFixed(2));
      }
      if (body.allowedImageModel !== undefined) {
        updates.allowedImageModel = cleanField(body.allowedImageModel, 120);
      }

      const updated = db.updateContentStudioAiConfig(updates, String(req.user?.id || "admin"));
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "ADMIN_UPDATE_CONTENT_STUDIO_AI_CONFIG",
        targetType: "system",
        targetId: "content_studio_ai_config",
        targetName: "Content Studio AI Governance",
        details: updates,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      await db.flushPersistence();

      return res.json({
        success: true,
        aiConfig: updated,
      });
    }
  );

  // Admin HQ: Generate 3-4 offline diverse Creative Brain composition variations ($0.00, no external AI needed)
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/items/:itemId/variations",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Creative Brain variations cannot include '${releaseKey}'.`,
        });
      }

      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      const aspectRatio: ArtistContentStudioAspectRatio = VALID_CONTENT_RATIOS.has(req.body?.aspectRatio)
        ? req.body.aspectRatio
        : item.aspectRatios[0] || "4:5";
      const primaryFamily: ContentStudioVisualFamily = VALID_VISUAL_FAMILIES.has(req.body?.visualFamily)
        ? req.body.visualFamily
        : item.visualFamily || "editorial_luxury";
      const count = Math.max(2, Math.min(4, Number(req.body?.count || 4)));
      const seedOffset = Math.max(0, Math.min(999, Number(req.body?.seedOffset || 0)));
      const deterministicSeed =
        typeof req.body?.deterministicSeed === "string" && req.body.deterministicSeed.trim()
          ? cleanField(req.body.deterministicSeed, 120)
          : undefined;
      const singleSlotIndex =
        req.body?.variationSlotIndex !== undefined &&
        req.body?.variationSlotIndex !== null &&
        Number.isFinite(Number(req.body.variationSlotIndex))
          ? Math.max(0, Math.min(12, Math.floor(Number(req.body.variationSlotIndex))))
          : undefined;

      const usePhoto = req.body?.useApprovedPhoto !== false && Boolean(item.likenessConsentGranted);
      const photoRes = usePhoto
        ? await resolveApprovedPhotoBuffer({
            workspaceId: wsId,
            likenessConsentGranted: item.likenessConsentGranted,
          })
        : null;

      const headline = cleanField(req.body?.customHeadline || item.title, 120);
      const subline = cleanField(req.body?.customSubline || item.conceptSummary || item.captionDraft || "", 200);
      const ctaText = cleanField(req.body?.customCta || item.ctaText || "STAY CONNECTED", 40);
      const pillarLabel = CONTENT_STUDIO_PILLARS.find((p) => p.id === item.pillarId)?.shortLabel || "Studio";

      const { context, variations } =
        typeof singleSlotIndex === "number"
          ? (() => {
              const single = regenerateSingleVariation({
                workspaceId: wsId,
                aspectRatio,
                primaryFamily,
                headline,
                subline,
                ctaText,
                hasArtistPhoto: Boolean(photoRes?.buffer),
                artistPhotoBuffer: photoRes?.buffer || null,
                slotIndex: singleSlotIndex,
                seedOffset,
                deterministicSeed,
              });
              return { context: single.context, variations: [single.variation] };
            })()
          : generateCreativeBrainVariations({
              workspaceId: wsId,
              aspectRatio,
              primaryFamily,
              pillarId: item.pillarId,
              targetPlatforms: item.targetPlatforms,
              headline,
              subline,
              ctaText,
              hasArtistPhoto: Boolean(photoRes?.buffer),
              artistPhotoBuffer: photoRes?.buffer || null,
              count,
              seedOffset,
              deterministicSeed,
            });

      const withPreviews = await Promise.all(
        variations.map(async (plan) => {
          const thumb = await renderCreativeBrainPlanPreviewDataUri({
            plan,
            artistName: context.artistName,
            genre: context.primaryGenre,
            headline,
            subline,
            ctaText,
            pillarLabel,
            artistPhotoBuffer: photoRes?.buffer || null,
          });
          return {
            ...plan,
            qcSummary: thumb.qcReport,
            previewDataUri: thumb.previewDataUri,
          };
        })
      );

      return res.json({
        success: true,
        context: {
          identityState: context.identityState,
          pendingIdentityNotice: context.pendingIdentityNotice,
          approvedIdentityVersionId: context.approvedIdentityVersionId || null,
          approvedIdentityVersionNumber: context.approvedIdentityVersionNumber || null,
          approvedIdentityDirectionName: context.approvedIdentityDirectionName || null,
          palette: context.palette,
          typographyPreference: context.typographyPreference,
          preferredVisualFamilies: context.preferredVisualFamilies,
        },
        variations: withPreviews,
      });
    }
  );

  // Admin HQ: Offline live composition preview ($0.00, Sharp + resvg only, no AI calls)
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/items/:itemId/preview",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Creative Brain preview cannot include '${releaseKey}'.`,
        });
      }

      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      const brainCtx = resolveCreativeBrainContext({ workspaceId: wsId });
      const dna = resolveWorkspaceDnaPalette(wsId);
      const pillarLabel = CONTENT_STUDIO_PILLARS.find((p) => p.id === item.pillarId)?.shortLabel || "Studio";

      const destSpec = req.body?.platformDestination
        ? getPlatformDestinationSpec(String(req.body.platformDestination) as CreativeBrainPlatformDestination)
        : null;
      const aspectRatio: ArtistContentStudioAspectRatio = VALID_CONTENT_RATIOS.has(req.body?.aspectRatio)
        ? req.body.aspectRatio
        : destSpec?.aspectRatio || item.aspectRatios[0] || "4:5";
      const visualFamily: ContentStudioVisualFamily = VALID_VISUAL_FAMILIES.has(req.body?.visualFamily)
        ? req.body.visualFamily
        : item.visualFamily || "editorial_luxury";

      const safeHex = (val: unknown, fallback: string) =>
        typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim().toUpperCase() : fallback;
      const incomingPalette = req.body?.paletteOverrides && typeof req.body.paletteOverrides === "object"
        ? req.body.paletteOverrides
        : null;
      const effectivePalette = {
        primaryHex: safeHex(incomingPalette?.primaryHex, brainCtx.palette.primaryHex),
        secondaryHex: safeHex(incomingPalette?.secondaryHex, brainCtx.palette.secondaryHex),
        accentHex: safeHex(incomingPalette?.accentHex, brainCtx.palette.accentHex),
        canvasHex: safeHex(incomingPalette?.canvasHex, brainCtx.palette.canvasHex),
        inkHex: safeHex(incomingPalette?.inkHex, brainCtx.palette.inkHex),
      };

      const incomingPlan =
        req.body?.compositionPlan && typeof req.body.compositionPlan === "object"
          ? ({
              ...(req.body.compositionPlan as CreativeBrainCompositionPlan),
              palette: incomingPalette
                ? effectivePalette
                : (req.body.compositionPlan as CreativeBrainCompositionPlan).palette,
            } as CreativeBrainCompositionPlan)
          : undefined;

      const baseElements = incomingPlan?.elements
        ? incomingPlan.elements
        : buildBlueprintElements(visualFamily, aspectRatio);
      const elementOverrides = sanitizeElementOverrides(req.body?.elementOverrides, baseElements);
      if (req.body?.platformDestination && destSpec) {
        elementOverrides.platformDestination = destSpec.id;
      }

      const usePhoto =
        req.body?.useApprovedPhoto !== false &&
        elementOverrides.useApprovedPhoto !== false &&
        Boolean(item.likenessConsentGranted);
      const photoRes = usePhoto
        ? await resolveApprovedPhotoBuffer({
            workspaceId: wsId,
            likenessConsentGranted: item.likenessConsentGranted,
          })
        : null;

      const headline = cleanField(req.body?.customHeadline || item.title, 120);
      const subline = cleanField(req.body?.customSubline || item.conceptSummary || item.captionDraft || "", 200);
      const ctaText = cleanField(req.body?.customCta || item.ctaText || "STAY CONNECTED", 40);

      const rendered = await renderContentStudioDirectionPng({
        visualFamily,
        aspectRatio,
        artistName: brainCtx.artistName || dna.artistName,
        genre: brainCtx.primaryGenre || dna.genre,
        headline,
        subline,
        ctaText,
        pillarLabel,
        palette: effectivePalette,
        artistPhotoBuffer: photoRes?.buffer || null,
        compositionPlan: incomingPlan,
        elementOverrides,
        identityState: brainCtx.identityState,
        approvedIdentityVersionId: brainCtx.approvedIdentityVersionId,
        targetSquareSize:
          aspectRatio === "1:1" &&
          (Number(req.body?.targetSquareSize) === 3000 || destSpec?.id === "master_cover_3000")
            ? 3000
            : undefined,
      });

      const sharpModule = (await import("sharp")).default;
      const previewBuf = await sharpModule(rendered.buffer)
        .resize(720, null, { fit: "inside" })
        .jpeg({ quality: 86 })
        .toBuffer();

      return res.json({
        success: true,
        generationSource: "sharp_resvg",
        estimatedCostUsd: 0,
        width: rendered.width,
        height: rendered.height,
        sha256: rendered.sha256,
        previewDataUri: `data:image/jpeg;base64,${previewBuf.toString("base64")}`,
        compositionPlan: rendered.compositionPlan,
        qcReport: rendered.qcReport,
      });
    }
  );

  // Admin HQ private notes update on a weekly content plan (never exposed to artists or support)
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/plans/:planId/notes",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const { workspaceId: wsId, planId } = req.params;
      const existing = db.getArtistContentPlanById(wsId, planId);
      if (!existing) {
        return res.status(404).json({ error: "Weekly content plan not found in this workspace." });
      }
      const notes = cleanField(req.body?.internalAdminNotes ?? "", 2000);
      const updated = db.updateArtistContentPlan(wsId, planId, {
        internalAdminNotes: notes,
      });
      await db.flushPersistence();
      return res.json({ success: true, plan: updated });
    }
  );

  // Admin HQ: Start production on a request (creates linked private ArtistContentItemRecord + durable initial job)
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/requests/:requestId/start-production",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Studio production cannot include '${releaseKey}'.`,
        });
      }

      const { workspaceId: wsId, requestId } = req.params;
      const request = db.getArtistContentRequestById(wsId, requestId);
      if (!request) {
        return res.status(404).json({ error: "Content Studio request not found." });
      }

      if (request.linkedContentItemId) {
        const existingItem = db.getArtistContentItemById(wsId, request.linkedContentItemId);
        if (existingItem) {
          return res.json({ success: true, reused: true, request, item: existingItem });
        }
      }

      const rawMethod = String(
        req.body?.productionMethod ||
          request.productionMethod ||
          request.structuredBrief?.recommendedProductionApproach ||
          "SMART_TEMPLATE"
      );
      const productionMethod: ContentStudioProductionMethod =
        rawMethod === "ADMIN_DESIGNED" || rawMethod === "AI_ASSISTED" || rawMethod === "SMART_TEMPLATE"
          ? rawMethod
          : "SMART_TEMPLATE";

      const rawFamily = String(
        req.body?.visualFamily ||
          request.visualFamilyPreference ||
          request.structuredBrief?.visualFamily ||
          "editorial_luxury"
      );
      const visualFamily: ContentStudioVisualFamily = VALID_VISUAL_FAMILIES.has(rawFamily as ContentStudioVisualFamily)
        ? (rawFamily as ContentStudioVisualFamily)
        : "editorial_luxury";

      const adminId = String(req.user?.id || "admin");
      const internalAdminNotes = req.body?.internalAdminNotes
        ? cleanField(req.body.internalAdminNotes, 2000)
        : request.internalAdminNotes;
      const internalProductionRationale = req.body?.internalProductionRationale
        ? cleanField(req.body.internalProductionRationale, 1500)
        : request.internalProductionRationale;

      const createdItem = db.createArtistContentItem({
        workspaceId: wsId,
        requestId: request.id,
        title: cleanField(req.body?.title || request.structuredBrief?.proposedHeadline || request.title, 140),
        conceptSummary: cleanField(
          req.body?.conceptSummary || request.structuredBrief?.creativeConcept || request.artistPrompt,
          1200
        ),
        pillarId: request.pillarId || request.structuredBrief?.pillarId || "identity_story",
        visualFamily,
        status: "in_production",
        artistVisible: false,
        targetPlatforms: request.targetPlatforms,
        aspectRatios: request.preferredAspectRatios,
        captionDraft: request.structuredBrief?.captionDraft,
        captionAlternatives: request.structuredBrief?.captionAlternatives,
        ctaText: request.structuredBrief?.ctaText,
        hashtags: request.structuredBrief?.hashtags,
        scheduledPublishDate: request.desiredPublishDate,
        currentAssetIds: [],
        createdBy: adminId,
        visualDirectionNote: request.structuredBrief?.visualDirection,
        missingContextNote: request.structuredBrief?.missingMaterialsPrompt || undefined,
        likenessConsentGranted: request.likenessConsentGranted,
        productionMethod,
        internalAdminNotes,
        internalProductionRationale,
        assignedAdminUserId: adminId,
        estimatedCostUsd: 0,
        productionJobs: [],
      });

      const updatedRequest = db.updateArtistContentRequest(wsId, request.id, {
        status: "in_production",
        linkedContentItemId: createdItem.id,
        productionMethod,
        assignedAdminUserId: adminId,
        internalAdminNotes,
        internalProductionRationale,
        statusHistory: [
          ...(request.statusHistory || []),
          {
            status: "in_production" as const,
            label: formatRequestStatusForArtist("in_production"),
            actorRole: "creative_team" as const,
            note: "Production started by Creative Department",
            at: new Date().toISOString(),
          },
        ].slice(-30),
      });

      syncPresenceItemToWorkDesk({
        workspaceId: wsId,
        item: createdItem,
        actorUserId: adminId,
        action: "in_production",
      });

      await db.flushPersistence();
      return res.status(201).json({
        success: true,
        reused: false,
        request: updatedRequest || request,
        item: createdItem,
      });
    }
  );

  // Admin HQ: Triage request status (Under Review, Awaiting Information, Quality Review, Cancelled)
  apiRouter.patch(
    "/admin/content-studio/v2/workspaces/:workspaceId/requests/:requestId/status",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const { workspaceId: wsId, requestId } = req.params;
      const existing = db.getArtistContentRequestById(wsId, requestId);
      if (!existing) {
        return res.status(404).json({ error: "Content Studio request not found." });
      }
      const nextStatus = String(req.body?.status || "").trim() as import("../../src/types").ContentStudioRequestStatus;
      if (!VALID_REQUEST_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: "Unsupported request status." });
      }
      const note = cleanField(req.body?.note || req.body?.awaitingInfoPrompt || "", 500);
      const now = new Date().toISOString();
      const updated = db.updateArtistContentRequest(wsId, existing.id, {
        status: nextStatus,
        ...(nextStatus === "awaiting_information" ? { awaitingInfoPrompt: note || "Please share a quick detail so we can proceed." } : {}),
        ...(req.body?.internalAdminNotes !== undefined
          ? { internalAdminNotes: cleanField(req.body.internalAdminNotes, 2000) }
          : {}),
        statusHistory: [
          ...(existing.statusHistory || []),
          {
            status: nextStatus,
            label: formatRequestStatusForArtist(nextStatus),
            actorRole: "creative_team" as const,
            note: note || undefined,
            at: now,
          },
        ].slice(-30),
      });
      await db.flushPersistence();
      return res.json({ success: true, request: updated || existing });
    }
  );

  // Admin HQ: Serve private uploaded reference attachment for review
  apiRouter.get(
    "/admin/content-studio/v2/workspaces/:workspaceId/requests/:requestId/attachments/:attachmentId/file",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const { workspaceId: wsId, requestId, attachmentId } = req.params;
      const reqRec = db.getArtistContentRequestById(wsId, requestId);
      const att = reqRec?.referenceAttachments?.find((a) => a.id === attachmentId);
      if (!reqRec || !att || !att.storageKey) {
        return res.status(404).json({ error: "Reference attachment not found." });
      }
      const buf = await readPrivateArtworkBufferDurable(att.storageKey);
      if (!buf || buf.length === 0) {
        return res.status(404).json({ error: "Reference attachment file is unavailable." });
      }
      res.setHeader("Content-Type", att.mimeType || "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Content-Disposition", `inline; filename="${att.fileName.replace(/"/g, "")}"`);
      return res.send(buf);
    }
  );

  // Admin HQ: Edit concept, copy, caption, pillar, visual family, internal notes, or mark revisions addressed
  apiRouter.patch(
    "/admin/content-studio/v2/workspaces/:workspaceId/items/:itemId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Studio updates cannot include '${releaseKey}'.`,
        });
      }

      const { workspaceId: wsId, itemId } = req.params;
      const existing = db.getArtistContentItemById(wsId, itemId);
      if (!existing) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      const patch: Partial<ArtistContentItemRecord> = {};
      if (req.body?.title !== undefined) {
        const cleaned = cleanField(req.body.title, 140);
        if (!cleaned) return res.status(400).json({ error: "Item title cannot be empty." });
        patch.title = cleaned;
      }
      if (req.body?.conceptSummary !== undefined) {
        patch.conceptSummary = cleanField(req.body.conceptSummary, 1400);
      }
      if (req.body?.pillarId !== undefined) {
        const p = String(req.body.pillarId) as ContentStudioPillarId;
        if (!VALID_PILLAR_IDS.has(p)) return res.status(400).json({ error: "Unsupported pillarId." });
        patch.pillarId = p;
      }
      if (req.body?.visualFamily !== undefined) {
        const v = String(req.body.visualFamily) as ContentStudioVisualFamily;
        if (!VALID_VISUAL_FAMILIES.has(v)) return res.status(400).json({ error: "Unsupported visualFamily." });
        patch.visualFamily = v;
      }
      if (req.body?.productionMethod !== undefined) {
        const pm = String(req.body.productionMethod);
        if (pm === "ADMIN_DESIGNED" || pm === "AI_ASSISTED" || pm === "SMART_TEMPLATE") {
          patch.productionMethod = pm;
        }
      }
      if (req.body?.captionDraft !== undefined) patch.captionDraft = cleanField(req.body.captionDraft, 1600);
      if (Array.isArray(req.body?.captionAlternatives)) {
        patch.captionAlternatives = req.body.captionAlternatives.map((x: unknown) => cleanField(x, 600)).filter(Boolean).slice(0, 4);
      }
      if (req.body?.ctaText !== undefined) patch.ctaText = cleanField(req.body.ctaText, 120);
      if (Array.isArray(req.body?.hashtags)) {
        patch.hashtags = req.body.hashtags.map((h: unknown) => cleanField(h, 40)).filter(Boolean).slice(0, 10);
      }
      if (Array.isArray(req.body?.targetPlatforms)) {
        const plats = req.body.targetPlatforms
          .map((p: unknown) => String(p || "").trim() as ContentStudioPlatform)
          .filter((p: ContentStudioPlatform) => VALID_PLATFORMS.has(p));
        if (plats.length > 0) patch.targetPlatforms = Array.from(new Set(plats));
      }
      if (Array.isArray(req.body?.aspectRatios)) {
        const ratios = req.body.aspectRatios
          .map((r: unknown) => String(r || "").trim() as ArtistContentStudioAspectRatio)
          .filter((r: ArtistContentStudioAspectRatio) => VALID_CONTENT_RATIOS.has(r));
        if (ratios.length > 0) patch.aspectRatios = Array.from(new Set(ratios));
      }
      if (req.body?.scheduledPublishDate !== undefined) {
        const d = String(req.body.scheduledPublishDate || "").trim();
        if (d && !ISO_DATE_RE.test(d)) return res.status(400).json({ error: "Invalid scheduledPublishDate." });
        patch.scheduledPublishDate = d || undefined;
      }
      if (req.body?.visualDirectionNote !== undefined) patch.visualDirectionNote = cleanField(req.body.visualDirectionNote, 400);
      if (req.body?.missingContextNote !== undefined) patch.missingContextNote = cleanField(req.body.missingContextNote, 400);
      if (req.body?.internalAdminNotes !== undefined) patch.internalAdminNotes = cleanField(req.body.internalAdminNotes, 2000);
      if (req.body?.internalProductionRationale !== undefined) {
        patch.internalProductionRationale = cleanField(req.body.internalProductionRationale, 1500);
      }
      if (req.body?.creativeBrainPlan && typeof req.body.creativeBrainPlan === "object") {
        const draftPlan = req.body.creativeBrainPlan as CreativeBrainCompositionPlan;
        const safeFam = VALID_VISUAL_FAMILIES.has(draftPlan.visualFamily)
          ? draftPlan.visualFamily
          : existing.visualFamily || "editorial_luxury";
        const safeRatio = VALID_CONTENT_RATIOS.has(draftPlan.aspectRatio)
          ? draftPlan.aspectRatio
          : existing.aspectRatios[0] || "4:5";
        const safeHex = (val: unknown, fallback: string) =>
          typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim().toUpperCase() : fallback;
        const sanitizedDraft: CreativeBrainCompositionPlan = {
          id: cleanField(draftPlan.id || `cbplan_draft_${Date.now().toString(36)}`, 80),
          variationIndex: Math.max(1, Math.min(12, Math.floor(Number(draftPlan.variationIndex || 1)))),
          title: cleanField(draftPlan.title || "Saved Creative Draft", 120),
          rationale: cleanField(draftPlan.rationale || "Draft composition saved from Creative Editor.", 400),
          visualFamily: safeFam,
          aspectRatio: safeRatio,
          identityState: draftPlan.identityState === "approved" ? "approved" : "pending_identity",
          ...(draftPlan.approvedIdentityVersionId
            ? { approvedIdentityVersionId: cleanField(draftPlan.approvedIdentityVersionId, 80) }
            : {}),
          ...(draftPlan.approvedIdentityVersionNumber
            ? { approvedIdentityVersionNumber: Number(draftPlan.approvedIdentityVersionNumber) }
            : {}),
          elements: sanitizeElementOverrides(
            draftPlan.elements,
            buildBlueprintElements(safeFam, safeRatio)
          ),
          palette: {
            primaryHex: safeHex(draftPlan.palette?.primaryHex, "#3E627A"),
            secondaryHex: safeHex(draftPlan.palette?.secondaryHex, "#222B33"),
            accentHex: safeHex(draftPlan.palette?.accentHex, "#DFB87E"),
            canvasHex: safeHex(draftPlan.palette?.canvasHex, "#0E1015"),
            inkHex: safeHex(draftPlan.palette?.inkHex, "#F5F2EB"),
          },
          diversityKey: cleanField(draftPlan.diversityKey || `${safeFam}:${safeRatio}`, 220),
          ...(draftPlan.qcSummary ? { qcSummary: draftPlan.qcSummary } : {}),
        };
        patch.creativeBrainPlan = sanitizedDraft;
        patch.creativeBrainPlanId = sanitizedDraft.id;
        patch.visualFamily = safeFam;
      }

      if (req.body?.markRevisionAddressedId) {
        db.updateArtistContentRevision(wsId, String(req.body.markRevisionAddressedId), {
          status: "addressed",
          addressedAt: new Date().toISOString(),
          addressedBy: String(req.user?.id || "admin"),
        });
      }

      const updated = db.updateArtistContentItem(wsId, existing.id, patch);
      await db.flushPersistence();
      return res.json({ success: true, item: updated || existing });
    }
  );

  // Admin HQ: Execute durable production job (SMART_TEMPLATE 6-direction/16-template OR AI_ASSISTED copy/image)
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/items/:itemId/produce",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Studio production cannot include '${releaseKey}'.`,
        });
      }

      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      const rawIdempotency = cleanField(
        req.headers?.["idempotency-key"] || req.body?.idempotencyKey || "",
        120
      );
      if (rawIdempotency) {
        const existingJob = (item.productionJobs || []).find(
          (j) => j.idempotencyKey === rawIdempotency && j.stage === "completed"
        );
        if (existingJob) {
          const assets = existingJob.resultAssetIds
            .map((aid) => db.getArtistContentAssetById(wsId, aid))
            .filter(Boolean);
          return res.json({ success: true, reused: true, item, job: existingJob, assets });
        }
      }

      const requestedMethod = String(req.body?.productionMethod || item.productionMethod || "SMART_TEMPLATE");
      const productionMethod: ContentStudioProductionMethod =
        requestedMethod === "AI_ASSISTED" || requestedMethod === "ADMIN_DESIGNED" || requestedMethod === "SMART_TEMPLATE"
          ? requestedMethod
          : "SMART_TEMPLATE";

      const modeRaw = String(req.body?.mode || (productionMethod === "AI_ASSISTED" ? "ai_copy" : "smart_direction"));
      const mode: "creative_brain_composition" | "smart_direction" | "secondary_template" | "ai_copy" | "ai_image" =
        modeRaw === "creative_brain_composition" ||
        modeRaw === "secondary_template" ||
        modeRaw === "ai_copy" ||
        modeRaw === "ai_image"
          ? modeRaw
          : "smart_direction";

      const visualFamily: ContentStudioVisualFamily = VALID_VISUAL_FAMILIES.has(req.body?.visualFamily)
        ? req.body.visualFamily
        : item.visualFamily || "editorial_luxury";
      const aspectRatio: ArtistContentStudioAspectRatio = VALID_CONTENT_RATIOS.has(req.body?.aspectRatio)
        ? req.body.aspectRatio
        : item.aspectRatios[0] || "4:5";

      const adminId = String(req.user?.id || "admin");
      const now = new Date().toISOString();
      const jobId = `csjob_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
      const previousAttempts = (item.productionJobs || []).length;

      const job: ContentStudioProductionJobRecord = {
        id: jobId,
        workspaceId: wsId,
        ownership: "content_studio",
        requestId: item.requestId,
        contentItemId: item.id,
        productionMethod,
        visualFamily,
        aspectRatio,
        stage: "running",
        attempts: previousAttempts + 1,
        generationSource: mode === "ai_copy" || mode === "ai_image" ? "ai_gemini" : "sharp_resvg",
        estimatedCostUsd: 0,
        resultAssetIds: [],
        idempotencyKey: rawIdempotency || undefined,
        createdBy: adminId,
        startedAt: now,
        updatedAt: now,
      };

      const appendJob = (finalJob: ContentStudioProductionJobRecord, extraPatch?: Partial<ArtistContentItemRecord>) => {
        const current = db.getArtistContentItemById(wsId, item.id) || item;
        const nextJobs = [
          finalJob,
          ...((current.productionJobs || []).filter((j) => j.id !== finalJob.id)),
        ].slice(0, 30);
        return db.updateArtistContentItem(wsId, item.id, {
          ...extraPatch,
          productionJobs: nextJobs,
        });
      };

      // Persist queued/running marker before execution
      appendJob(job, {
        status: item.status === "idea" ? "in_production" : item.status,
        productionMethod,
        visualFamily,
      });

      const existingAssets = db.getArtistContentAssets(wsId, item.id);
      const nextVersion =
        existingAssets.length > 0 ? Math.max(...existingAssets.map((a) => a.version || 1)) + 1 : 1;

      if (mode === "ai_copy") {
        const copyRes = await generateAiCopyForItem({
          workspaceId: wsId,
          userId: adminId,
          contentItemId: item.id,
          title: cleanField(req.body?.customHeadline || item.title, 140),
          conceptSummary: cleanField(req.body?.conceptSummary || item.conceptSummary, 1000),
          pillarId: item.pillarId,
          visualFamily,
          targetPlatforms: item.targetPlatforms,
          revisionNote: req.body?.revisionNote ? cleanField(req.body.revisionNote, 400) : undefined,
        });

        if (!copyRes.ok) {
          const copyFail = copyRes as { ok: false; status: number; code: string; error: string };
          const failedJob: ContentStudioProductionJobRecord = {
            ...job,
            stage: "failed",
            estimatedCostUsd: 0,
            errorCode: copyFail.code,
            errorMessage: copyFail.error,
            completedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          const updatedItem = appendJob(failedJob);
          await db.flushPersistence();
          return res.status(copyFail.status).json({
            error: copyFail.error,
            code: copyFail.code,
            job: failedJob,
            item: updatedItem || item,
          });
        }

        const copyProviderId = copyRes.provider === "openai" ? "openai" : "google_gemini";
        const copySource = copyRes.provider === "openai" ? "ai_openai" : "ai_gemini";

        const completedJob: ContentStudioProductionJobRecord = {
          ...job,
          stage: "completed",
          generationSource: copySource,
          modelUsed: copyRes.modelUsed,
          estimatedCostUsd: copyRes.estimatedCostUsd,
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        db.createArtistContentGenerationUsage({
          workspaceId: wsId,
          userId: adminId,
          requestId: item.requestId,
          contentItemId: item.id,
          kind: "copy_generation",
          providerId: copyProviderId,
          model: copyRes.modelUsed,
          inputTokens: copyRes.inputTokens,
          outputTokens: copyRes.outputTokens,
          estimatedCostUsd: copyRes.estimatedCostUsd,
        });

        const updatedItem = appendJob(completedJob, {
          title: copyRes.headline,
          conceptSummary: copyRes.conceptSummary,
          captionDraft: copyRes.captionDraft,
          captionAlternatives: copyRes.captionAlternatives,
          ctaText: copyRes.ctaText,
          hashtags: copyRes.hashtags,
          visualDirectionNote: copyRes.visualDirectionNote || item.visualDirectionNote,
          generationSource: copySource,
          estimatedCostUsd: Number(((item.estimatedCostUsd || 0) + copyRes.estimatedCostUsd).toFixed(4)),
        });

        await db.flushPersistence();
        return res.json({ success: true, item: updatedItem || item, job: completedJob });
      }

      if (mode === "ai_image") {
        const imgRes = await generateAiContentImageForItem({
          workspaceId: wsId,
          userId: adminId,
          contentItemId: item.id,
          title: cleanField(req.body?.customHeadline || item.title, 140),
          conceptSummary: cleanField(req.body?.conceptSummary || item.conceptSummary, 1000),
          visualFamily,
          aspectRatio,
          likenessConsentGranted: item.likenessConsentGranted,
          customArtDirectionPrompt: req.body?.artDirectionPrompt
            ? cleanField(req.body.artDirectionPrompt, 500)
            : undefined,
        });

        if (!imgRes.ok) {
          const imgFail = imgRes as { ok: false; status: number; code: string; error: string };
          const failedJob: ContentStudioProductionJobRecord = {
            ...job,
            stage: "failed",
            estimatedCostUsd: 0,
            errorCode: imgFail.code,
            errorMessage: imgFail.error,
            completedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          const updatedItem = appendJob(failedJob);
          await db.flushPersistence();
          return res.status(imgFail.status).json({
            error: imgFail.error,
            code: imgFail.code,
            job: failedJob,
            item: updatedItem || item,
          });
        }

        const stored = await storePrivateArtworkBufferDurable({
          workspaceId: wsId,
          projectId: item.id,
          kind: "rev",
          ext: imgRes.ext,
          buffer: imgRes.buffer,
          contentType: imgRes.mimeType,
        });

        const asset = db.createArtistContentAsset({
          workspaceId: wsId,
          contentItemId: item.id,
          version: nextVersion,
          source: "ai_generated",
          aspectRatio,
          mimeType: imgRes.mimeType,
          width: imgRes.width,
          height: imgRes.height,
          sizeBytes: stored.sizeBytes,
          sha256: imgRes.sha256,
          storageKey: stored.storageKey,
          objectKey: stored.objectKey,
          storageDriver: stored.driver === "s3_compatible" ? "r2" : "local",
          artistVisible: false,
          uploadedBy: adminId,
          providerId: "google_gemini",
          modelUsed: imgRes.modelUsed,
        });

        db.createArtistContentGenerationUsage({
          workspaceId: wsId,
          userId: adminId,
          requestId: item.requestId,
          contentItemId: item.id,
          kind: "image_generation",
          providerId: "google_gemini",
          model: imgRes.modelUsed,
          estimatedCostUsd: imgRes.estimatedCostUsd,
        });

        const completedJob: ContentStudioProductionJobRecord = {
          ...job,
          stage: "completed",
          modelUsed: imgRes.modelUsed,
          estimatedCostUsd: imgRes.estimatedCostUsd,
          resultAssetIds: [asset.id],
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const current = db.getArtistContentItemById(wsId, item.id) || item;
        const updatedItem = appendJob(completedJob, {
          generationSource: "ai_gemini",
          currentAssetIds: [asset.id, ...current.currentAssetIds],
          aspectRatios: Array.from(new Set([...current.aspectRatios, aspectRatio])),
          estimatedCostUsd: Number(((current.estimatedCostUsd || 0) + imgRes.estimatedCostUsd).toFixed(4)),
        });

        await db.flushPersistence();
        return res.json({ success: true, item: updatedItem || item, asset, job: completedJob });
      }

      // SMART_TEMPLATE / CREATIVE_BRAIN_COMPOSITION (8 visual families + modular Element Library OR 16 secondary templates)
      try {
        const brainCtx = resolveCreativeBrainContext({ workspaceId: wsId });
        const dna = resolveWorkspaceDnaPalette(wsId);
        const pillarLabel = CONTENT_STUDIO_PILLARS.find((p) => p.id === item.pillarId)?.shortLabel || "Studio";
        const usePhoto = req.body?.useApprovedPhoto !== false && Boolean(item.likenessConsentGranted);
        const photoRes = usePhoto
          ? await resolveApprovedPhotoBuffer({
              workspaceId: wsId,
              likenessConsentGranted: item.likenessConsentGranted,
            })
          : null;

        const headline = cleanField(req.body?.customHeadline || item.title, 120);
        const subline = cleanField(req.body?.customSubline || item.conceptSummary || item.captionDraft || "", 200);
        const ctaText = cleanField(req.body?.customCta || item.ctaText || "STAY CONNECTED", 40);

        const incomingPlan =
          req.body?.compositionPlan && typeof req.body.compositionPlan === "object"
            ? (req.body.compositionPlan as CreativeBrainCompositionPlan)
            : undefined;
        const incomingOverrides =
          req.body?.elementOverrides && typeof req.body.elementOverrides === "object"
            ? (req.body.elementOverrides as Partial<CreativeBrainElementSelection>)
            : undefined;

        if (mode === "secondary_template" && req.body?.templateKey) {
          const rendered = await renderSecondaryStudioTemplateForItem({
            templateKey: String(req.body.templateKey),
            aspectRatio,
            themeMode: "dna",
            artistName: brainCtx.artistName || dna.artistName,
            genre: brainCtx.primaryGenre || dna.genre,
            headline,
            subline,
            ctaText,
            palette: brainCtx.palette,
            artistPhotoBuffer: photoRes?.buffer || null,
          });

          const stored = await storePrivateArtworkBufferDurable({
            workspaceId: wsId,
            projectId: item.id,
            kind: "rev",
            ext: rendered.ext,
            buffer: rendered.buffer,
            contentType: rendered.mimeType,
          });

          const asset = db.createArtistContentAsset({
            workspaceId: wsId,
            contentItemId: item.id,
            version: nextVersion,
            source: "smart_template",
            aspectRatio,
            mimeType: rendered.mimeType,
            width: rendered.width,
            height: rendered.height,
            sizeBytes: stored.sizeBytes,
            sha256: rendered.sha256,
            storageKey: stored.storageKey,
            objectKey: stored.objectKey,
            storageDriver: stored.driver === "s3_compatible" ? "r2" : "local",
            templateKey: String(req.body.templateKey),
            artistVisible: false,
            uploadedBy: adminId,
            providerId: "sharp_resvg",
            modelUsed: "legacy_studio_template",
          });

          db.createArtistContentGenerationUsage({
            workspaceId: wsId,
            userId: adminId,
            requestId: item.requestId,
            contentItemId: item.id,
            kind: "template_render",
            providerId: "sharp_resvg",
            model: asset.modelUsed,
            estimatedCostUsd: 0,
          });

          const completedJob: ContentStudioProductionJobRecord = {
            ...job,
            stage: "completed",
            generationSource: "sharp_resvg",
            modelUsed: asset.modelUsed,
            estimatedCostUsd: 0,
            resultAssetIds: [asset.id],
            completedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          const current = db.getArtistContentItemById(wsId, item.id) || item;
          const updatedItem = appendJob(completedJob, {
            generationSource: "sharp_resvg",
            creativeIdentityStatus: brainCtx.identityState,
            creativeIdentityVersionNumber: brainCtx.approvedIdentityVersionNumber,
            currentAssetIds: [asset.id, ...current.currentAssetIds],
            aspectRatios: Array.from(new Set([...current.aspectRatios, aspectRatio])),
          });

          await db.flushPersistence();
          return res.json({ success: true, item: updatedItem || item, asset, job: completedJob });
        }

        const safeHexProd = (val: unknown, fallback: string) =>
          typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim().toUpperCase() : fallback;
        const incomingPaletteProd =
          req.body?.paletteOverrides && typeof req.body.paletteOverrides === "object"
            ? req.body.paletteOverrides
            : null;
        const effectivePaletteProd = {
          primaryHex: safeHexProd(incomingPaletteProd?.primaryHex, brainCtx.palette.primaryHex),
          secondaryHex: safeHexProd(incomingPaletteProd?.secondaryHex, brainCtx.palette.secondaryHex),
          accentHex: safeHexProd(incomingPaletteProd?.accentHex, brainCtx.palette.accentHex),
          canvasHex: safeHexProd(incomingPaletteProd?.canvasHex, brainCtx.palette.canvasHex),
          inkHex: safeHexProd(incomingPaletteProd?.inkHex, brainCtx.palette.inkHex),
        };
        const destSpecProd = req.body?.platformDestination
          ? getPlatformDestinationSpec(String(req.body.platformDestination) as CreativeBrainPlatformDestination)
          : null;
        const targetSquareSize =
          aspectRatio === "1:1" &&
          (Number(req.body?.targetSquareSize) === 3000 ||
            destSpecProd?.id === "master_cover_3000" ||
            incomingOverrides?.platformDestination === "master_cover_3000")
            ? 3000
            : undefined;

        const rendered = await renderContentStudioDirectionPng({
          visualFamily,
          aspectRatio,
          artistName: brainCtx.artistName || dna.artistName,
          genre: brainCtx.primaryGenre || dna.genre,
          headline,
          subline,
          ctaText,
          pillarLabel,
          palette: effectivePaletteProd,
          artistPhotoBuffer: photoRes?.buffer || null,
          compositionPlan: incomingPlan
            ? {
                ...incomingPlan,
                palette: incomingPaletteProd ? effectivePaletteProd : incomingPlan.palette,
              }
            : undefined,
          elementOverrides: incomingOverrides,
          identityState: brainCtx.identityState,
          approvedIdentityVersionId: brainCtx.approvedIdentityVersionId,
          targetSquareSize,
        });

        const stored = await storePrivateArtworkBufferDurable({
          workspaceId: wsId,
          projectId: item.id,
          kind: "rev",
          ext: rendered.ext,
          buffer: rendered.buffer,
          contentType: rendered.mimeType,
        });

        const modelUsed =
          mode === "creative_brain_composition"
            ? `creative_brain:${rendered.compositionPlan.elements.layoutStructureId}:${rendered.visualFamily}`
            : `smart_direction:${rendered.visualFamily}`;

        const asset = db.createArtistContentAsset({
          workspaceId: wsId,
          contentItemId: item.id,
          version: nextVersion,
          source: "smart_template",
          aspectRatio,
          mimeType: rendered.mimeType,
          width: rendered.width,
          height: rendered.height,
          sizeBytes: stored.sizeBytes,
          sha256: rendered.sha256,
          storageKey: stored.storageKey,
          objectKey: stored.objectKey,
          storageDriver: stored.driver === "s3_compatible" ? "r2" : "local",
          templateKey: rendered.visualFamily,
          artistVisible: false,
          uploadedBy: adminId,
          providerId: "sharp_resvg",
          modelUsed,
          compositionPlanId: rendered.compositionPlan.id,
          qcReport: rendered.qcReport,
        });

        db.createArtistContentGenerationUsage({
          workspaceId: wsId,
          userId: adminId,
          requestId: item.requestId,
          contentItemId: item.id,
          kind: "template_render",
          providerId: "sharp_resvg",
          model: asset.modelUsed,
          estimatedCostUsd: 0,
        });

        const completedJob: ContentStudioProductionJobRecord = {
          ...job,
          stage: "completed",
          generationSource: "sharp_resvg",
          modelUsed: asset.modelUsed,
          estimatedCostUsd: 0,
          resultAssetIds: [asset.id],
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const current = db.getArtistContentItemById(wsId, item.id) || item;
        const updatedItem = appendJob(completedJob, {
          generationSource: "sharp_resvg",
          visualFamily: rendered.visualFamily,
          creativeBrainPlanId: rendered.compositionPlan.id,
          creativeBrainPlan: rendered.compositionPlan,
          lastQcReport: rendered.qcReport,
          creativeIdentityStatus: brainCtx.identityState,
          creativeIdentityVersionNumber: brainCtx.approvedIdentityVersionNumber,
          currentAssetIds: [asset.id, ...current.currentAssetIds],
          aspectRatios: Array.from(new Set([...current.aspectRatios, aspectRatio])),
        });

        await db.flushPersistence();
        return res.json({
          success: true,
          item: updatedItem || item,
          asset,
          job: completedJob,
          compositionPlan: rendered.compositionPlan,
          qcReport: rendered.qcReport,
        });
      } catch (err: any) {
        const errMsg = err?.message || "Smart artwork composition failed.";
        const failedJob: ContentStudioProductionJobRecord = {
          ...job,
          stage: "failed",
          estimatedCostUsd: 0,
          errorCode: "RENDER_FAILED",
          errorMessage: errMsg,
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const updatedItem = appendJob(failedJob);
        await db.flushPersistence();
        return res.status(500).json({ error: errMsg, code: "RENDER_FAILED", job: failedJob, item: updatedItem || item });
      }
    }
  );

  // Admin HQ: Upload Admin-Designed Artwork (PNG/JPEG/WEBP validated via magic bytes & stored privately)
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/items/:itemId/assets/upload",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Studio uploads cannot include '${releaseKey}'.`,
        });
      }

      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      const rawDataUri = String(req.body?.dataUri || req.body?.dataUrl || "").trim();
      const decoded = decodeCoverDataUri(rawDataUri);
      if (!decoded.ok) {
        const decodeFail = decoded as { ok: false; error: string };
        return res.status(400).json({ error: decodeFail.error, code: "INVALID_UPLOAD_IMAGE" });
      }

      const inspected = inspectCoverImageBuffer(decoded.buffer, {
        declaredMime: decoded.declaredMime,
        maxBytes: 25 * 1024 * 1024,
      });
      if (!inspected.ok || !inspected.ext || !inspected.mimeType || !inspected.width || !inspected.height) {
        return res.status(400).json({
          error: inspected.technicalErrors[0] || "Uploaded artwork failed binary verification.",
          code: "INVALID_UPLOAD_IMAGE",
          technicalErrors: inspected.technicalErrors,
        });
      }

      const aspectRatio: ArtistContentStudioAspectRatio = VALID_CONTENT_RATIOS.has(req.body?.aspectRatio)
        ? req.body.aspectRatio
        : item.aspectRatios[0] || "4:5";

      const adminId = String(req.user?.id || "admin");
      const stored = await storePrivateArtworkBufferDurable({
        workspaceId: wsId,
        projectId: item.id,
        kind: "rev",
        ext: inspected.ext,
        buffer: decoded.buffer,
        contentType: inspected.mimeType,
      });

      const existingAssets = db.getArtistContentAssets(wsId, item.id);
      const nextVersion =
        existingAssets.length > 0 ? Math.max(...existingAssets.map((a) => a.version || 1)) + 1 : 1;

      const asset = db.createArtistContentAsset({
        workspaceId: wsId,
        contentItemId: item.id,
        version: nextVersion,
        source: "admin_upload",
        aspectRatio,
        mimeType: inspected.mimeType,
        width: inspected.width,
        height: inspected.height,
        sizeBytes: stored.sizeBytes,
        sha256: inspected.sha256 || stored.sha256,
        storageKey: stored.storageKey,
        objectKey: stored.objectKey,
        storageDriver: stored.driver === "s3_compatible" ? "r2" : "local",
        artistVisible: req.body?.artistVisible === true,
        uploadedBy: adminId,
        internalAdminNotes: req.body?.notes ? cleanField(req.body.notes, 500) : undefined,
        providerId: "keedohub_admin_designer",
      });

      const now = new Date().toISOString();
      const job: ContentStudioProductionJobRecord = {
        id: `csjob_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`,
        workspaceId: wsId,
        ownership: "content_studio",
        requestId: item.requestId,
        contentItemId: item.id,
        productionMethod: "ADMIN_DESIGNED",
        visualFamily: item.visualFamily,
        aspectRatio,
        stage: "completed",
        attempts: (item.productionJobs || []).length + 1,
        generationSource: "admin_upload",
        estimatedCostUsd: 0,
        resultAssetIds: [asset.id],
        createdBy: adminId,
        startedAt: now,
        completedAt: now,
        updatedAt: now,
      };

      const updatedItem = db.updateArtistContentItem(wsId, item.id, {
        productionMethod: "ADMIN_DESIGNED",
        generationSource: "admin_upload",
        currentAssetIds: [asset.id, ...item.currentAssetIds],
        aspectRatios: Array.from(new Set([...item.aspectRatios, aspectRatio])),
        productionJobs: [job, ...(item.productionJobs || [])].slice(0, 30),
      });

      await db.flushPersistence();
      return res.status(201).json({
        success: true,
        asset,
        item: updatedItem || item,
        job,
      });
    }
  );

  // Admin HQ: Deliver draft / updated revision to the Artist for review
  apiRouter.post(
    "/admin/content-studio/v2/workspaces/:workspaceId/items/:itemId/deliver",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const releaseKey = detectReleaseLinkageInPayload(req.body);
      if (releaseKey) {
        return res.status(400).json({
          code: "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN",
          error: `Content Studio delivery cannot include '${releaseKey}'.`,
        });
      }

      const { workspaceId: wsId, itemId } = req.params;
      const item = db.getArtistContentItemById(wsId, itemId);
      if (!item) {
        return res.status(404).json({ error: "Content Studio item not found." });
      }

      if (!canTransitionContentItemStatus(item.status, "awaiting_artist_review") && item.status !== "awaiting_artist_review") {
        // Allow re-delivering updated drafts cleanly if previously approved
        if (item.status !== "approved" && item.status !== "ready_to_publish") {
          return res.status(409).json({
            error: `Cannot deliver item to artist while in '${item.status}' state.`,
          });
        }
      }

      const candidateItem: ArtistContentItemRecord = {
        ...item,
        ...(req.body?.title ? { title: cleanField(req.body.title, 140) } : {}),
        ...(req.body?.conceptSummary ? { conceptSummary: cleanField(req.body.conceptSummary, 1400) } : {}),
        ...(req.body?.captionDraft ? { captionDraft: cleanField(req.body.captionDraft, 1600) } : {}),
        ...(req.body?.ctaText ? { ctaText: cleanField(req.body.ctaText, 120) } : {}),
      };

      const presenceQualityGate = evaluatePresenceQualityGate({
        workspaceId: wsId,
        item: candidateItem,
      });

      const criticalBlockingDimensions = new Set([
        "factual_accuracy",
        "likeness_permissions",
        "platform_suitability",
        "export_technical_quality",
        "visual_quality",
      ]);
      const hardBlockers = presenceQualityGate.checks.filter(
        (c) => c.status === "fail" && criticalBlockingDimensions.has(c.dimension)
      );
      if (hardBlockers.length > 0) {
        db.updateArtistContentItem(wsId, item.id, { presenceQualityGate });
        await db.flushPersistence();
        return res.status(422).json({
          code: "PRESENCE_QUALITY_GATE_FAILED",
          error: hardBlockers.map((b) => `${b.label}: ${b.detail}`).join(" "),
          presenceQualityGate,
        });
      }

      const allAssets = db.getArtistContentAssets(wsId, item.id);
      const selectedAssetIds = Array.isArray(req.body?.assetIds) && req.body.assetIds.length > 0
        ? new Set(req.body.assetIds.map((id: unknown) => String(id)))
        : null;

      const updatedAssets = allAssets.map((a) => {
        const shouldShow = selectedAssetIds ? selectedAssetIds.has(a.id) : true;
        return db.updateArtistContentAsset(wsId, a.id, { artistVisible: shouldShow }) || a;
      });

      const now = new Date().toISOString();
      const adminId = String(req.user?.id || "admin");
      const openRevisions = db
        .getArtistContentRevisions(wsId, item.id)
        .filter((r) => r.status === "open");
      for (const rev of openRevisions) {
        db.updateArtistContentRevision(wsId, rev.id, {
          status: "addressed",
          addressedAt: now,
          addressedBy: adminId,
        });
      }

      const patch: Partial<ArtistContentItemRecord> = {
        status: "awaiting_artist_review",
        artistVisible: true,
        artistDecision: undefined,
        presenceQualityGate,
      };
      if (req.body?.title) patch.title = candidateItem.title;
      if (req.body?.conceptSummary) patch.conceptSummary = candidateItem.conceptSummary;
      if (req.body?.captionDraft) patch.captionDraft = candidateItem.captionDraft;
      if (req.body?.ctaText) patch.ctaText = candidateItem.ctaText;

      const updatedItem = db.updateArtistContentItem(wsId, item.id, patch);
      if (item.requestId) {
        const reqRec = db.getArtistContentRequestById(wsId, item.requestId);
        const nextHistory = [
          ...(reqRec?.statusHistory || []),
          {
            status: "awaiting_artist_approval" as const,
            label: formatRequestStatusForArtist("awaiting_artist_approval"),
            actorRole: "creative_team" as const,
            note: "Sent to artist for review and approval",
            at: now,
          },
        ].slice(-30);
        db.updateArtistContentRequest(wsId, item.requestId, {
          status: "awaiting_artist_approval",
          statusHistory: nextHistory,
        });
      }
      syncPresenceItemToWorkDesk({
        workspaceId: wsId,
        item: updatedItem || { ...candidateItem, ...patch },
        actorUserId: adminId,
        action: "awaiting_artist_review",
      });

      await db.flushPersistence();
      return res.json({
        success: true,
        item: updatedItem || item,
        assets: updatedAssets.filter((a) => a.artistVisible),
        addressedRevisionsCount: openRevisions.length,
        presenceQualityGate,
      });
    }
  );

  // Admin HQ: Private asset file preview (including unpublished work-in-progress versions)
  apiRouter.get(
    "/admin/content-studio/v2/workspaces/:workspaceId/assets/:assetId/file",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator access is required." });
      }
      const { workspaceId: wsId, assetId } = req.params;
      const asset = db.getArtistContentAssetById(wsId, assetId);
      if (!asset) {
        return res.status(404).json({ error: "Content Studio asset not found." });
      }
      const buf = await readPrivateArtworkBufferDurable(asset.storageKey);
      if (!buf || buf.length === 0) {
        return res.status(404).json({ error: "Content Studio asset file is unavailable." });
      }
      res.setHeader("Content-Type", asset.mimeType || "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      return res.send(buf);
    }
  );

  // Content Studio V2 Intelligence: cadence diagnostics, variety/overuse detection, calendar suggestions & next actions
  apiRouter.get(
    "/workspaces/:workspaceId/content-studio/v2/intelligence",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = String(req.params.workspaceId || "");
      try {
        const intelligence = analyzeContentStudioIntelligence(wsId);
        return res.json({ success: true, intelligence });
      } catch (err: any) {
        return res.status(400).json({ error: err?.message || "Failed to generate content intelligence." });
      }
    }
  );

  // Content Studio V2 Platform Copy Adaptation (strictly release-isolated evergreen workflow)
  apiRouter.post(
    "/workspaces/:workspaceId/content-studio/v2/intelligence/adapt-copy",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = String(req.params.workspaceId || "");
      if (!canEditWorkspaceContent(req.user, wsId)) {
        return res.status(403).json({ error: "Forbidden: Editor access required for content studio adaptation." });
      }
      const forbiddenRelease = detectReleaseLinkageInPayload(req.body || {});
      if (forbiddenRelease) {
        return res.status(400).json({
          error: "Artist Content Studio V2 is strictly for evergreen artist content and cannot attach releases or campaigns.",
          code: "CONTENT_STUDIO_RELEASE_SEPARATION",
          field: forbiddenRelease,
        });
      }
      try {
        const result = await generatePlatformCopyAdaptations({
          workspaceId: wsId,
          itemId: req.body?.itemId ? String(req.body.itemId) : undefined,
          topic: req.body?.topic ? String(req.body.topic) : undefined,
          baseCaption: req.body?.baseCaption ? String(req.body.baseCaption) : undefined,
          pillarId: req.body?.pillarId ? String(req.body.pillarId) : undefined,
          platforms: Array.isArray(req.body?.platforms) ? req.body.platforms : undefined,
          useAi: Boolean(req.body?.useAi),
        });
        await db.flushPersistence();
        return res.json({ success: true, ...result });
      } catch (err: any) {
        return res.status(err?.statusCode || 400).json({ error: err?.message || "Platform copy adaptation failed." });
      }
    }
  );
}
