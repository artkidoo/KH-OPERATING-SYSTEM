import type { Request, Response, Router } from "express";
import { db } from "../db.js";
import { isFullSystemAdmin } from "../security/guards.js";
import {
  DESIGN_MASTER_FAMILIES,
  DESIGN_MASTER_FOUNDATION_VERSION,
  STANDARD_DIMENSIONS,
  getDesignMasterById,
  getDesignMasterRegistrySummary,
  getDesignMasterUsageHistory,
  queryDesignMasters,
  registerCustomDesignMaster,
  updateDesignMasterStatus,
  type DesignMasterAspectRatio,
  type DesignMasterFamilyId,
  type DesignMasterPlatformId,
  type DesignMasterProductionType,
  type DesignMasterStatus,
} from "../domain/designMasterRegistry.js";
import {
  getDesignMasterRenderCacheStats,
  renderDesignMasterPngAsync,
} from "../domain/designMasterRenderer.js";
import {
  checkAndRecordProductionUsage,
  getAdminProductionAiAnalyticsSummary,
  getProductionCostGovernance,
  recommendContentStudioMasters,
  selectCampaignDesignDirection,
  updateProductionCostGovernance,
  type CampaignObjective,
} from "../domain/templateSelectionIntelligence.js";
import { validateAssetProductionQc } from "../domain/creativeQualityControl.js";
import { CREATIVE_INTELLIGENCE_PRODUCTS } from "../ai/creativeIntelligenceRegistry.js";
import { getGeminiProviderSummary } from "../ai/geminiClient.js";
import {
  analyzeCreativeIdentityIntelligence,
  recommendAiCreativeDirection,
} from "../domain/creativeIdentityIntelligence.js";

type AuthedRequest = Request & {
  user?: {
    id: string;
    email?: string;
    name?: string;
    systemRole?: string;
  };
};

export interface CreativeProductionRouteDeps {
  requireAuth: any;
  requireSystemAdmin: any;
  requireWorkspaceAccess?: any;
  requireWorkspaceIdentity?: any;
  aiRateLimit?: any;
  canEditWorkspaceContent?: (user: any, workspaceId: string) => boolean;
}

/**
 * Creative Production & Template Intelligence API routes.
 * Admin endpoints require system admin; artist intelligence endpoints enforce tenant workspace access & strip internal metadata.
 */
export function registerCreativeProductionRoutes(
  apiRouter: Router,
  deps: CreativeProductionRouteDeps
): void {
  const {
    requireAuth,
    requireSystemAdmin,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    aiRateLimit,
    canEditWorkspaceContent,
  } = deps;

  const ensureFullAdmin = (req: AuthedRequest, res: Response): boolean => {
    if (!isFullSystemAdmin(req.user?.systemRole)) {
      res.status(403).json({
        error: "Full system administrator access is required for creative production mutations.",
        code: "FULL_ADMIN_REQUIRED",
      });
      return false;
    }
    return true;
  };

  // Summary snapshot: counts by family/status, cache telemetry, cost governance, AI analytics
  apiRouter.get(
    "/admin/creative-production/summary",
    requireAuth,
    requireSystemAdmin,
    (_req: Request, res: Response) => {
      const registry = getDesignMasterRegistrySummary();
      const cache = getDesignMasterRenderCacheStats();
      const costGovernance = getProductionCostGovernance();
      const analytics = getAdminProductionAiAnalyticsSummary({
        productsMeta: CREATIVE_INTELLIGENCE_PRODUCTS.map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          minimumTier: p.minimumTier,
        })),
        providerSummary: getGeminiProviderSummary(),
      });
      res.json({
        success: true,
        foundationVersion: DESIGN_MASTER_FOUNDATION_VERSION,
        registry,
        cache,
        costGovernance,
        analytics,
        supportedDimensions: STANDARD_DIMENSIONS,
      });
    }
  );

  // Detailed AI & production analytics endpoint (Admin HQ only — never artist-facing)
  apiRouter.get(
    "/admin/creative-production/analytics",
    requireAuth,
    requireSystemAdmin,
    (_req: Request, res: Response) => {
      const analytics = getAdminProductionAiAnalyticsSummary({
        productsMeta: CREATIVE_INTELLIGENCE_PRODUCTS.map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          minimumTier: p.minimumTier,
        })),
        providerSummary: getGeminiProviderSummary(),
      });
      res.json({ success: true, analytics });
    }
  );

  // Filtered, paginated query over the 50+ design masters
  apiRouter.get(
    "/admin/creative-production/masters",
    requireAuth,
    requireSystemAdmin,
    (req: Request, res: Response) => {
      const result = queryDesignMasters({
        family: req.query.family ? (String(req.query.family) as DesignMasterFamilyId | "all") : undefined,
        status: req.query.status ? (String(req.query.status) as DesignMasterStatus | "all") : undefined,
        productionType: req.query.productionType
          ? (String(req.query.productionType) as DesignMasterProductionType)
          : undefined,
        aspectRatio: req.query.aspectRatio
          ? (String(req.query.aspectRatio) as DesignMasterAspectRatio)
          : undefined,
        platform: req.query.platform ? (String(req.query.platform) as DesignMasterPlatformId) : undefined,
        supportsTypographicOnly: req.query.typographicOnly === "true" ? true : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 25,
      });
      res.json({
        success: true,
        ...result,
        families: DESIGN_MASTER_FAMILIES,
      });
    }
  );

  // Single master detail + recent usage count
  apiRouter.get(
    "/admin/creative-production/masters/:templateId",
    requireAuth,
    requireSystemAdmin,
    (req: Request, res: Response) => {
      const master = getDesignMasterById(req.params.templateId);
      if (!master) {
        res.status(404).json({ error: "Design master not found.", code: "TEMPLATE_NOT_FOUND" });
        return;
      }
      const usage = getDesignMasterUsageHistory({ templateId: master.id, limit: 25 });
      res.json({ success: true, master, recentUsage: usage });
    }
  );

  // Register a new custom design master (full admin only)
  apiRouter.post(
    "/admin/creative-production/masters",
    requireAuth,
    requireSystemAdmin,
    async (req: AuthedRequest, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      try {
        const created = registerCustomDesignMaster(req.body, req.user!.id);
        await db.flushPersistence();
        res.status(201).json({ success: true, master: created });
      } catch (err: any) {
        res.status(err?.statusCode || 400).json({
          error: err?.message || "Failed to register design master.",
          errors: err?.errors,
        });
      }
    }
  );

  // Update lifecycle status, deprecation replacement, or version bump (full admin only)
  apiRouter.patch(
    "/admin/creative-production/masters/:templateId/status",
    requireAuth,
    requireSystemAdmin,
    async (req: AuthedRequest, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      try {
        const status = String(req.body?.status || "").trim() as DesignMasterStatus;
        if (!["active", "draft", "deprecated"].includes(status)) {
          res.status(400).json({ error: "status must be active, draft, or deprecated." });
          return;
        }
        const bumpVersion =
          req.body?.bumpVersion === "patch" ||
          req.body?.bumpVersion === "minor" ||
          req.body?.bumpVersion === "major"
            ? req.body.bumpVersion
            : undefined;
        const updated = updateDesignMasterStatus({
          templateId: req.params.templateId,
          status,
          deprecatedById: req.body?.deprecatedById ? String(req.body.deprecatedById) : undefined,
          bumpVersion,
          actorId: req.user!.id,
          note: req.body?.note ? String(req.body.note) : undefined,
        });
        db.logActivity(
          "system",
          req.user!.id,
          req.user!.email || req.user!.name || "admin",
          "design_master_status_updated",
          "design_master",
          updated.id,
          `Status=${updated.status}, version=${updated.version}${updated.deprecatedById ? `, replacedBy=${updated.deprecatedById}` : ""}`
        );
        await db.flushPersistence();
        res.json({ success: true, master: updated });
      } catch (err: any) {
        res.status(err?.statusCode || 400).json({
          error: err?.message || "Failed to update design master status.",
        });
      }
    }
  );

  // Live rendered multi-format preview PNG with deterministic QC headers
  apiRouter.get(
    "/admin/creative-production/masters/:templateId/preview",
    requireAuth,
    requireSystemAdmin,
    async (req: Request, res: Response) => {
      try {
        const ratio = (String(req.query.aspectRatio || "4:5") as DesignMasterAspectRatio);
        const master = getDesignMasterById(req.params.templateId);
        if (!master) {
          res.status(404).json({ error: "Design master not found." });
          return;
        }
        const workspaceId = req.query.workspaceId ? String(req.query.workspaceId) : "preview";
        if (workspaceId !== "preview") {
          const budget = checkAndRecordProductionUsage({ kind: "render_job", workspaceId });
          if (!budget.allowed) {
            res.status(429).json({ error: budget.reason || "Daily render limit reached." });
            return;
          }
        }
        const artistName = String(req.query.artistName || "Preview Artist").slice(0, 60);
        const headline = String(req.query.headline || master.name).slice(0, 90);
        const subline = String(req.query.subline || master.description).slice(0, 140);
        const ctaText = String(req.query.ctaText || "Listen Now").slice(0, 32);
        const bgHex = String(req.query.bgHex || (master.colorRules.modePreference === "light" ? "#F4F0E8" : "#111318"));
        const primaryHex = String(req.query.primaryHex || "#273043");
        const accentHex = String(req.query.accentHex || "#C89B54");

        const result = await renderDesignMasterPngAsync({
          templateId: master.id,
          aspectRatio: ratio,
          artistName,
          headline,
          subline,
          ctaText,
          palette: { bgHex, primaryHex, secondaryHex: primaryHex, accentHex },
          allowNonActive: true,
        });

        res.setHeader("Content-Type", "image/png");
        res.setHeader("Cache-Control", "private, max-age=120");
        res.setHeader("X-KH-Template-Id", result.templateId);
        res.setHeader("X-KH-Template-Version", result.templateVersion);
        res.setHeader("X-KH-QC-Passed", String(result.qcReport.passed));
        res.setHeader("X-KH-QC-Score", String(result.qcReport.score));
        res.setHeader("X-KH-Cache-Hit", String(result.cacheHit));
        res.setHeader("X-KH-Render-Ms", String(result.renderDurationMs));
        res.send(result.buffer);
      } catch (err: any) {
        res.status(err?.statusCode || 400).json({
          error: err?.message || "Failed to render design master preview.",
          code: err?.code,
          supportedFormats: err?.supportedFormats,
        });
      }
    }
  );

  // Campaign-level selection intelligence simulator / admin override preview
  apiRouter.post(
    "/admin/creative-production/select-preview",
    requireAuth,
    requireSystemAdmin,
    (req: Request, res: Response) => {
      try {
        const workspaceId = String(req.body?.workspaceId || "").trim();
        if (!workspaceId) {
          res.status(400).json({ error: "workspaceId is required." });
          return;
        }
        const decision = selectCampaignDesignDirection({
          workspaceId,
          releaseId: req.body?.releaseId ? String(req.body.releaseId) : undefined,
          productionType: (req.body?.productionType as DesignMasterProductionType) || "release_campaign",
          objective: (req.body?.objective as CampaignObjective) || "launch_single",
          genre: req.body?.genre ? String(req.body.genre) : undefined,
          moodHints: Array.isArray(req.body?.moodHints) ? req.body.moodHints.map(String) : undefined,
          requiredAspectRatio: req.body?.requiredAspectRatio
            ? (String(req.body.requiredAspectRatio) as DesignMasterAspectRatio)
            : undefined,
          hasReleaseArtwork: Boolean(req.body?.hasReleaseArtwork ?? true),
          hasArtistPhoto: Boolean(req.body?.hasArtistPhoto ?? false),
          deliverableKeys: Array.isArray(req.body?.deliverableKeys)
            ? req.body.deliverableKeys.slice(0, 30)
            : [
                { key: "cover_art_direction", stage: "foundation" },
                { key: "presave_smartlink_hero", stage: "foundation" },
                { key: "release_date_announcement", stage: "pre_release" },
                { key: "out_now_hero_poster", stage: "release_day" },
                { key: "lyric_spotlight_card", stage: "post_release" },
              ],
          overrideFamily: req.body?.overrideFamily ? (String(req.body.overrideFamily) as DesignMasterFamilyId) : undefined,
          overrideTemplateId: req.body?.overrideTemplateId ? String(req.body.overrideTemplateId) : undefined,
          seed: req.body?.seed !== undefined ? Number(req.body.seed) : 0,
        });
        res.json({ success: true, decision });
      } catch (err: any) {
        res.status(err?.statusCode || 400).json({
          error: err?.message || "Failed to evaluate template selection.",
        });
      }
    }
  );

  // Non-release Content Studio V2 recommendation bridge (strictly release-free)
  apiRouter.post(
    "/admin/creative-production/content-studio/recommend",
    requireAuth,
    requireSystemAdmin,
    (req: Request, res: Response) => {
      try {
        const workspaceId = String(req.body?.workspaceId || "").trim();
        if (!workspaceId) {
          res.status(400).json({ error: "workspaceId is required." });
          return;
        }
        const result = recommendContentStudioMasters({
          workspaceId,
          pillarId: req.body?.pillarId ? String(req.body.pillarId) : undefined,
          aspectRatio: req.body?.aspectRatio ? (String(req.body.aspectRatio) as DesignMasterAspectRatio) : "4:5",
          hasArtistPhoto: Boolean(req.body?.hasArtistPhoto),
          overrideFamily: req.body?.overrideFamily ? (String(req.body.overrideFamily) as DesignMasterFamilyId) : undefined,
          overrideTemplateId: req.body?.overrideTemplateId ? String(req.body.overrideTemplateId) : undefined,
          limit: req.body?.limit ? Number(req.body.limit) : 6,
        });
        res.json({ success: true, ...result });
      } catch (err: any) {
        res.status(err?.statusCode || 400).json({
          error: err?.message || "Failed to recommend Content Studio masters.",
        });
      }
    }
  );

  // Template usage history
  apiRouter.get(
    "/admin/creative-production/usage-history",
    requireAuth,
    requireSystemAdmin,
    (req: Request, res: Response) => {
      const items = getDesignMasterUsageHistory({
        workspaceId: req.query.workspaceId ? String(req.query.workspaceId) : undefined,
        family: req.query.family ? (String(req.query.family) as DesignMasterFamilyId) : undefined,
        templateId: req.query.templateId ? String(req.query.templateId) : undefined,
        productionType: req.query.productionType
          ? (String(req.query.productionType) as DesignMasterProductionType)
          : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 50,
      });
      res.json({ success: true, items });
    }
  );

  // AI & render cost governance read/update
  apiRouter.get(
    "/admin/creative-production/cost-governance",
    requireAuth,
    requireSystemAdmin,
    (_req: Request, res: Response) => {
      res.json({ success: true, ...getProductionCostGovernance() });
    }
  );

  apiRouter.patch(
    "/admin/creative-production/cost-governance",
    requireAuth,
    requireSystemAdmin,
    async (req: AuthedRequest, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const updated = updateProductionCostGovernance(req.body || {});
      db.logActivity(
        "system",
        req.user!.id,
        req.user!.email || req.user!.name || "admin",
        "production_cost_governance_updated",
        "platform_settings",
        "productionCostGovernanceConfig",
        JSON.stringify(updated)
      );
      await db.flushPersistence();
      res.json({ success: true, config: updated });
    }
  );

  // Deterministic 11-category production QC check
  apiRouter.post(
    "/admin/creative-production/qc-check",
    requireAuth,
    requireSystemAdmin,
    (req: Request, res: Response) => {
      const templateId = req.body?.templateId ? String(req.body.templateId) : undefined;
      const master = templateId ? getDesignMasterById(templateId) : undefined;
      const aspectRatio = String(req.body?.aspectRatio || "4:5");
      const dim =
        STANDARD_DIMENSIONS[aspectRatio as DesignMasterAspectRatio] ||
        { width: Number(req.body?.expectedWidth) || 1080, height: Number(req.body?.expectedHeight) || 1350 };

      const qc = validateAssetProductionQc({
        templateId,
        aspectRatio,
        supportedAspectRatios: master?.supportedDimensions.map((d) => d.aspectRatio),
        expectedWidth: Number(req.body?.expectedWidth) || dim.width,
        expectedHeight: Number(req.body?.expectedHeight) || dim.height,
        requiresAsset: Boolean(req.body?.requiresAsset),
        hasAsset: Boolean(req.body?.hasAsset),
        artistName: req.body?.artistName ? String(req.body.artistName) : "",
        releaseTitle: req.body?.releaseTitle ? String(req.body.releaseTitle) : undefined,
        expectedReleaseTitle: req.body?.expectedReleaseTitle ? String(req.body.expectedReleaseTitle) : undefined,
        headline: req.body?.headline ? String(req.body.headline) : "",
        subline: req.body?.subline ? String(req.body.subline) : "",
        maxHeadlineChars: master?.typography.maxHeadlineChars,
        maxSublineChars: master?.typography.maxSublineChars,
        bgHex: req.body?.bgHex ? String(req.body.bgHex) : undefined,
        inkHex: req.body?.inkHex ? String(req.body.inkHex) : undefined,
        minContrastRatio: master?.qcRules.minContrastRatio,
        safeMarginPct: master?.composition.safeAreaPct,
      });

      res.json({ success: true, qc });
    }
  );

  // Admin HQ — Creative Identity Intelligence analysis (includes internal AI telemetry)
  apiRouter.post(
    "/admin/creative-production/workspaces/:workspaceId/identity-analysis",
    requireAuth,
    requireSystemAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const report = await analyzeCreativeIdentityIntelligence({
          workspaceId: String(req.params.workspaceId || ""),
          useAi: Boolean(req.body?.useAi),
          includeInternalMetrics: true,
        });
        res.json({ success: true, report });
      } catch (err: any) {
        res.status(err?.statusCode || 400).json({ error: err?.message || "Identity analysis failed." });
      }
    }
  );

  // Admin HQ — AI-assisted Creative Direction mapped to Phase 2 Design Masters & QC
  apiRouter.post(
    "/admin/creative-production/workspaces/:workspaceId/ai-direction-recommend",
    requireAuth,
    requireSystemAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const recommendation = await recommendAiCreativeDirection({
          workspaceId: String(req.params.workspaceId || ""),
          releaseId: req.body?.releaseId ? String(req.body.releaseId) : undefined,
          productionType: req.body?.productionType as DesignMasterProductionType | undefined,
          objective: req.body?.objective as CampaignObjective | undefined,
          aspectRatio: req.body?.aspectRatio as DesignMasterAspectRatio | undefined,
          overrideFamily: req.body?.overrideFamily as DesignMasterFamilyId | undefined,
          overrideTemplateId: req.body?.overrideTemplateId ? String(req.body.overrideTemplateId) : undefined,
          conceptNotes: req.body?.conceptNotes ? String(req.body.conceptNotes) : undefined,
          useAi: Boolean(req.body?.useAi),
        });
        res.json({ success: true, recommendation });
      } catch (err: any) {
        res.status(err?.statusCode || 400).json({ error: err?.message || "Creative direction recommendation failed." });
      }
    }
  );

  if (requireWorkspaceAccess && requireWorkspaceIdentity) {
    const artistIdentityMiddleware = requireWorkspaceIdentity("artist");
    const rateLimiter = aiRateLimit || ((_r: Request, _s: Response, next: any) => next());

    // Artist-safe Identity Intelligence summary (never leaks internal cost USD or provider models)
    apiRouter.get(
      "/workspaces/:workspaceId/intelligence/identity-analysis",
      requireAuth,
      requireWorkspaceAccess,
      artistIdentityMiddleware,
      async (req: Request, res: Response) => {
        try {
          const report = await analyzeCreativeIdentityIntelligence({
            workspaceId: String(req.params.workspaceId || ""),
            useAi: false,
            includeInternalMetrics: false,
          });
          res.json({ success: true, report });
        } catch (err: any) {
          res.status(err?.statusCode || 400).json({ error: err?.message || "Identity analysis failed." });
        }
      }
    );

    apiRouter.post(
      "/workspaces/:workspaceId/intelligence/identity-analysis",
      requireAuth,
      requireWorkspaceAccess,
      artistIdentityMiddleware,
      rateLimiter,
      async (req: AuthedRequest, res: Response) => {
        const wsId = String(req.params.workspaceId || "");
        if (canEditWorkspaceContent && !canEditWorkspaceContent(req.user!, wsId)) {
          res.status(403).json({ error: "Workspace editor access is required to run identity analysis." });
          return;
        }
        try {
          const report = await analyzeCreativeIdentityIntelligence({
            workspaceId: String(req.params.workspaceId || ""),
            useAi: Boolean(req.body?.useAi),
            includeInternalMetrics: false,
          });
          await db.flushPersistence();
          res.json({ success: true, report });
        } catch (err: any) {
          res.status(err?.statusCode || 400).json({ error: err?.message || "Identity analysis failed." });
        }
      }
    );

    // Artist-safe AI Creative Direction recommendation connected to Design Masters & approval workflow
    apiRouter.post(
      "/workspaces/:workspaceId/intelligence/creative-direction-recommend",
      requireAuth,
      requireWorkspaceAccess,
      artistIdentityMiddleware,
      rateLimiter,
      async (req: AuthedRequest, res: Response) => {
        const wsId = String(req.params.workspaceId || "");
        if (canEditWorkspaceContent && !canEditWorkspaceContent(req.user!, wsId)) {
          res.status(403).json({ error: "Workspace editor access is required to request creative direction." });
          return;
        }
        try {
          const recommendation = await recommendAiCreativeDirection({
            workspaceId: String(req.params.workspaceId || ""),
            releaseId: req.body?.releaseId ? String(req.body.releaseId) : undefined,
            productionType: req.body?.productionType as DesignMasterProductionType | undefined,
            objective: req.body?.objective as CampaignObjective | undefined,
            aspectRatio: req.body?.aspectRatio as DesignMasterAspectRatio | undefined,
            conceptNotes: req.body?.conceptNotes ? String(req.body.conceptNotes) : undefined,
            useAi: Boolean(req.body?.useAi),
          });
          await db.flushPersistence();
          res.json({ success: true, recommendation });
        } catch (err: any) {
          res.status(err?.statusCode || 400).json({ error: err?.message || "Creative direction recommendation failed." });
        }
      }
    );
  }
}
