import path from "node:path";
import fs from "node:fs";
import type { Router, Response, NextFunction } from "express";
import { db } from "../db";
import {
  ARTIST_CONTENT_STUDIO_COLLECTIONS,
  ARTIST_CONTENT_STUDIO_TEMPLATES,
  getContentStudioTemplateByKey,
  renderArtistContentStudioTemplatePng,
} from "../domain/artistContentStudio";
import { normalizeEvergreenAccess } from "../domain/artistProductCatalog";
import type {
  ArtistContentStudioAspectRatio,
  ArtistContentStudioThemeMode,
} from "../../src/types";

export interface ArtistContentStudioRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceAccess: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceIdentity: (identity: "artist") => (req: any, res: Response, next: NextFunction) => void;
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
  const vi = dna?.visualIdentity || {};
  const colors = vi?.colorPalette || {};
  const prefs = dna?.preferences?.preferredColours || {};
  const primaryHex =
    (SAFE_HEX_RE.test(colors?.primary || "") && colors.primary) ||
    (SAFE_HEX_RE.test(prefs?.primary || "") && prefs.primary) ||
    "#FF1E1E";
  const accentHex =
    (SAFE_HEX_RE.test(colors?.accent || "") && colors.accent) ||
    (SAFE_HEX_RE.test(prefs?.accent || "") && prefs.accent) ||
    primaryHex;
  const secondaryHex =
    (SAFE_HEX_RE.test(colors?.secondary || "") && colors.secondary) ||
    "#F4EFE6";
  const bgHex =
    (SAFE_HEX_RE.test(colors?.background || "") && colors.background) ||
    "#0B0B0E";
  return {
    artistName: String(dna?.stageName || dna?.artistName || db.getWorkspaceById(workspaceId)?.name || "Artist"),
    genre: String(dna?.primaryGenre || dna?.genre || "Independent Music"),
    primaryHex: primaryHex.toUpperCase(),
    accentHex: accentHex.toUpperCase(),
    secondaryHex: secondaryHex.toUpperCase(),
    bgHex: bgHex.toUpperCase(),
    photoUrl: typeof dna?.avatarUrl === "string" ? dna.avatarUrl : "",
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
}
