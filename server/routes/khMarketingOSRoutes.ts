import crypto from "node:crypto";
import fs from "node:fs";
import type { Router, Response, NextFunction } from "express";
import { db } from "../db";
import { isSafeAssetUrl } from "../security/guards";
import {
  DEFAULT_MARKETING_FORMAT,
  MARKETING_DESIGN_FAMILIES,
  MARKETING_FRANCHISES,
  PLATFORM_FORMAT_SPECS,
  buildStandardPlatformAdaptations,
} from "../domain/khMarketingEngine";
import {
  MOTION_CONCEPT_PRESETS,
  TEMPLATE_CATEGORY_META,
  buildDefaultBrandGovernance,
  buildStarterMarketingTemplates,
  generateCampaignPlan,
  getMarketingIntegrationStatuses,
  isFfmpegAvailable,
  runAiMarketingTeamRole,
  runMarketingQualityControl,
} from "../domain/khMarketingOS";
import {
  exportCarouselAsZip,
  renderCarouselSlidePng,
  renderMotionAssetMp4,
  resolveMarketingMediaPath,
  storeMarketingMediaBuffer,
} from "../domain/khMarketingMotionAndExport";
import {
  generateGeminiCoverArtwork,
  getGeminiImageModel,
} from "../ai/geminiClient";
import type {
  MarketingAiAgentRole,
  MarketingCarouselSlide,
  MarketingContentObjective,
  MarketingMotionConceptId,
  MarketingPlatformFormat,
  MarketingPublishChannel,
  MarketingPublishJobStatus,
  MarketingTemplateCategory,
} from "../../src/types";

export interface KhMarketingOSRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (roles?: string[]) => (req: any, res: Response, next: NextFunction) => void;
  isFullSystemAdmin: (role?: string) => boolean;
}

const VALID_CHANNELS = new Set<MarketingPublishChannel>([
  "facebook_page",
  "instagram_business",
  "whatsapp_status",
  "x",
  "tiktok",
  "youtube",
]);

const VALID_PUBLISH_STATUSES = new Set<MarketingPublishJobStatus>([
  "draft",
  "ready_for_review",
  "approved",
  "scheduled",
  "published",
  "failed",
  "manual_share",
]);

const VALID_FORMATS = new Set<string>(Object.keys(PLATFORM_FORMAT_SPECS));
const VALID_MOTION_CONCEPTS = new Set<string>(MOTION_CONCEPT_PRESETS.map((m) => m.id));
const VALID_TEMPLATE_CATS = new Set<string>(TEMPLATE_CATEGORY_META.map((t) => t.id));
const VALID_AI_ROLES = new Set<string>([
  "strategist",
  "content_planner",
  "creative_director",
  "copywriter",
  "quality_control",
]);
const SAFE_HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanStr(val: unknown, max: number): string {
  return String(val ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, max);
}

function cleanList(raw: unknown, maxItems = 12, maxLen = 240): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => cleanStr(x, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function writeAudit(req: any, action: string, targetType: any, targetId: string, details: Record<string, any>) {
  try {
    db.createAdminAuditLog({
      adminUserId: String(req.user?.id || "admin"),
      adminEmail: String(req.user?.email || ""),
      adminName: String(req.user?.fullName || req.user?.email || "Admin"),
      adminRole: req.user?.systemRole || "admin",
      action,
      targetType,
      targetId,
      details,
      result: "success",
    });
  } catch {
    // audit write must never break primary mutation response
  }
}

export function getOrInitBrandGovernance() {
  const existing = db.getMarketingBrandGovernance();
  if (existing) return existing;
  return db.upsertMarketingBrandGovernance(buildDefaultBrandGovernance());
}

export function getOrSeedTemplates() {
  const existing = db.getMarketingTemplates();
  if (existing.length > 0) return existing;
  const starter = buildStarterMarketingTemplates();
  db.seedMissingMarketingTemplates(starter);
  return db.getMarketingTemplates();
}

export function registerKhMarketingOSRoutes(apiRouter: Router, deps: KhMarketingOSRouteDeps) {
  const { requireAuth, requireAdmin, isFullSystemAdmin } = deps;

  const requireMutationAdmin = (req: any, res: Response): boolean => {
    if (!isFullSystemAdmin(req.user?.systemRole)) {
      res.status(403).json({
        error: "Full admin access is required to modify KH Marketing records.",
      });
      return false;
    }
    return true;
  };

  // =========================================================================
  // 1. MARKETING TODAY SUMMARY (FOR ADMIN COMMAND CENTRE)
  // =========================================================================

  apiRouter.get("/admin/marketing/today", requireAuth, requireAdmin(), (_req, res) => {
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const items = db.getMarketingContentItems();
      const campaigns = db.getMarketingCampaigns();
      const publishJobs = db.getMarketingPublishJobs();
      const motionAssets = db.getMarketingMotionAssets();
      const carousels = db.getMarketingCarousels();

      const awaitingApproval = items.filter((i) => i.status === "in_review");
      const scheduledToday = items.filter(
        (i) => i.plannedDate === todayIso && (i.status === "approved" || i.status === "scheduled" || i.status === "in_review")
      );
      const upcomingCampaigns = campaigns.filter(
        (c) => (c.status === "active" || c.status === "draft") && c.endDate >= todayIso
      );
      const recentlyCompleted = items
        .filter((i) => i.status === "published" || i.status === "approved")
        .slice()
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
        .slice(0, 5);
      const failedJobs = publishJobs.filter((j) => j.status === "failed");
      const draftItems = items.filter((i) => i.status === "draft" || i.status === "idea");
      const attentionCount = awaitingApproval.length + failedJobs.length;

      res.json({
        success: true,
        todayIso,
        metrics: {
          awaitingApproval: awaitingApproval.length,
          upcomingCampaigns: upcomingCampaigns.length,
          scheduledToday: scheduledToday.length,
          recentlyCompleted: recentlyCompleted.length,
          attentionCount,
          failedPublishJobs: failedJobs.length,
          draftBacklog: draftItems.length,
          carouselsCount: carousels.length,
          motionAssetsCount: motionAssets.length,
          renderedVideosCount: motionAssets.filter((m) => m.hasRenderedVideo).length,
        },
        lists: {
          awaitingApproval: awaitingApproval.slice(0, 4).map((i) => ({
            id: i.id,
            title: i.title,
            plannedDate: i.plannedDate,
            status: i.status,
          })),
          upcomingCampaigns: upcomingCampaigns.slice(0, 4).map((c) => ({
            id: c.id,
            name: c.name,
            startDate: c.startDate,
            endDate: c.endDate,
            status: c.status,
          })),
          scheduledToday: scheduledToday.slice(0, 4).map((i) => ({
            id: i.id,
            title: i.title,
            suggestedPublishTime: i.suggestedPublishTime,
            status: i.status,
          })),
          recentlyCompleted: recentlyCompleted.slice(0, 4).map((i) => ({
            id: i.id,
            title: i.title,
            status: i.status,
            updatedAt: i.updatedAt,
          })),
          attentionItems: [
            ...failedJobs.slice(0, 3).map((j) => ({
              id: j.id,
              kind: "publish_failed" as const,
              title: `${j.contentTitle} (${j.channel.replace(/_/g, " ")})`,
              detail: j.errorMessage || "Publishing failed — review on Publishing Desk.",
            })),
            ...awaitingApproval.slice(0, 3).map((i) => ({
              id: i.id,
              kind: "awaiting_approval" as const,
              title: i.title,
              detail: "Awaiting human approval before publishing.",
            })),
          ].slice(0, 5),
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to load Marketing Today summary." });
    }
  });

  // =========================================================================
  // 2. BRAND GOVERNANCE
  // =========================================================================

  apiRouter.get("/admin/marketing/brand-governance", requireAuth, requireAdmin(), (_req, res) => {
    const governance = getOrInitBrandGovernance();
    res.json({ success: true, governance });
  });

  apiRouter.put("/admin/marketing/brand-governance", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const current = getOrInitBrandGovernance();
      const body = req.body || {};
      const next = db.upsertMarketingBrandGovernance({
        brandName: cleanStr(body.brandName || current.brandName, 80) || "KeedoHub",
        tagline: cleanStr(body.tagline || current.tagline, 140),
        officialLogos: Array.isArray(body.officialLogos)
          ? body.officialLogos.slice(0, 10).map((l: any) => ({
              id: cleanStr(l?.id || "logo_" + crypto.randomUUID().slice(0, 6), 40),
              label: cleanStr(l?.label || "Logo", 80),
              variant: ["primary", "monogram", "white", "obsidian", "signal_red"].includes(l?.variant)
                ? l.variant
                : "primary",
              url: l?.url && isSafeAssetUrl(String(l.url)) ? String(l.url).slice(0, 500) : undefined,
              notes: cleanStr(l?.notes || "", 260),
            }))
          : current.officialLogos,
        brandColors: Array.isArray(body.brandColors)
          ? body.brandColors
              .slice(0, 12)
              .filter((c: any) => SAFE_HEX_RE.test(String(c?.hex || "")))
              .map((c: any) => ({
                name: cleanStr(c.name || "Color", 48),
                hex: String(c.hex).toUpperCase(),
                usage: cleanStr(c.usage || "", 160),
              }))
          : current.brandColors,
        typography:
          body.typography && typeof body.typography === "object"
            ? {
                displayFont: cleanStr(body.typography.displayFont || current.typography.displayFont, 100),
                bodyFont: cleanStr(body.typography.bodyFont || current.typography.bodyFont, 100),
                monoFont: cleanStr(body.typography.monoFont || current.typography.monoFont, 100),
                rules: cleanList(body.typography.rules ?? current.typography.rules, 12, 220),
              }
            : current.typography,
        visualIdentityRules:
          body.visualIdentityRules !== undefined
            ? cleanList(body.visualIdentityRules, 16, 260)
            : current.visualIdentityRules,
        voiceAndTone:
          body.voiceAndTone !== undefined ? cleanList(body.voiceAndTone, 16, 260) : current.voiceAndTone,
        approvedDescriptions:
          body.approvedDescriptions !== undefined
            ? cleanList(body.approvedDescriptions, 10, 420)
            : current.approvedDescriptions,
        approvedClaims:
          body.approvedClaims !== undefined ? cleanList(body.approvedClaims, 20, 280) : current.approvedClaims,
        prohibitedClaims:
          body.prohibitedClaims !== undefined
            ? cleanList(body.prohibitedClaims, 20, 280)
            : current.prohibitedClaims,
        approvedCtas:
          body.approvedCtas !== undefined ? cleanList(body.approvedCtas, 16, 60) : current.approvedCtas,
        productScreenshots: Array.isArray(body.productScreenshots)
          ? body.productScreenshots
              .slice(0, 20)
              .filter((s: any) => s?.url && isSafeAssetUrl(String(s.url)))
              .map((s: any) => ({
                id: cleanStr(s.id || "shot_" + crypto.randomUUID().slice(0, 6), 40),
                label: cleanStr(s.label || "Product Screenshot", 100),
                url: String(s.url).slice(0, 500),
                route: cleanStr(s.route || "", 80) || undefined,
              }))
          : current.productScreenshots,
        designReferences: Array.isArray(body.designReferences)
          ? body.designReferences
              .slice(0, 20)
              .filter((r: any) => r?.url && isSafeAssetUrl(String(r.url)))
              .map((r: any) => ({
                id: cleanStr(r.id || "ref_" + crypto.randomUUID().slice(0, 6), 40),
                label: cleanStr(r.label || "Design Reference", 100),
                url: String(r.url).slice(0, 500),
                notes: cleanStr(r.notes || "", 200) || undefined,
              }))
          : current.designReferences,
        updatedBy: String(req.user?.id || "admin"),
      });
      await db.flushPersistence();
      writeAudit(req, "marketing_brand_governance_updated", "marketing_brand_governance", next.id, {
        brandName: next.brandName,
      });
      res.json({ success: true, governance: next });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to update brand governance." });
    }
  });

  // =========================================================================
  // 3. EDITABLE TEMPLATE LIBRARY (14 CATEGORIES × 5 VISUAL FAMILIES)
  // =========================================================================

  apiRouter.get("/admin/marketing/templates", requireAuth, requireAdmin(), (req, res) => {
    const templates = getOrSeedTemplates();
    const { category, familyId } = req.query as Record<string, string>;
    const filtered = templates.filter((t) => {
      if (category && category !== "all" && t.category !== category) return false;
      if (familyId && familyId !== "all" && t.familyId !== familyId) return false;
      return true;
    });
    res.json({
      success: true,
      templates: filtered,
      categories: TEMPLATE_CATEGORY_META,
      families: MARKETING_DESIGN_FAMILIES,
    });
  });

  apiRouter.post("/admin/marketing/templates", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const name = cleanStr(req.body?.name, 100);
      if (!name) return res.status(400).json({ error: "Template name is required." });
      const category = VALID_TEMPLATE_CATS.has(req.body?.category)
        ? (req.body.category as MarketingTemplateCategory)
        : "editorial_cover";
      const created = db.createMarketingTemplate({
        name,
        category,
        familyId: req.body?.familyId || "culture_editorial",
        compositionArchetype: req.body?.compositionArchetype || "magazine_cover",
        description: cleanStr(req.body?.description || "", 320),
        defaultHeadline: cleanStr(req.body?.defaultHeadline || name, 120),
        defaultHook: cleanStr(req.body?.defaultHook || "", 140),
        defaultSupportingCopy: cleanStr(req.body?.defaultSupportingCopy || "", 260),
        defaultCaption: cleanStr(req.body?.defaultCaption || "", 1200),
        defaultCta: cleanStr(req.body?.defaultCta || "Explore KeedoHub", 60),
        defaultHashtags: cleanList(req.body?.defaultHashtags, 8, 40).map((h) =>
          h.startsWith("#") ? h : `#${h}`
        ),
        defaultTheme: ["default", "obsidian", "paper", "red"].includes(req.body?.defaultTheme)
          ? req.body.defaultTheme
          : "obsidian",
        defaultAccentHex: SAFE_HEX_RE.test(String(req.body?.defaultAccentHex || ""))
          ? String(req.body.defaultAccentHex).toUpperCase()
          : "#FF1E1E",
        supportedFormats: Object.keys(PLATFORM_FORMAT_SPECS) as MarketingPlatformFormat[],
        layoutNotes: cleanStr(req.body?.layoutNotes || "", 240),
        editableFields: ["headline", "hook", "supportingCopy", "caption", "cta", "hashtags", "themeOverride", "accentOverride"],
        isBuiltIn: false,
        usageCount: 0,
        createdBy: String(req.user?.id || "admin"),
      });
      await db.flushPersistence();
      writeAudit(req, "marketing_template_created", "marketing_template", created.id, { name: created.name });
      res.status(201).json({ success: true, template: created });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to create template." });
    }
  });

  apiRouter.patch("/admin/marketing/templates/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const existing = db.getMarketingTemplateById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Template not found." });
    const updates: Record<string, any> = { updatedBy: String(req.user?.id || "admin") };
    if (req.body?.name !== undefined) updates.name = cleanStr(req.body.name, 100) || existing.name;
    if (VALID_TEMPLATE_CATS.has(req.body?.category)) updates.category = req.body.category;
    if (req.body?.familyId) updates.familyId = req.body.familyId;
    if (req.body?.compositionArchetype) updates.compositionArchetype = req.body.compositionArchetype;
    if (req.body?.description !== undefined) updates.description = cleanStr(req.body.description, 320);
    if (req.body?.defaultHeadline !== undefined) updates.defaultHeadline = cleanStr(req.body.defaultHeadline, 120);
    if (req.body?.defaultHook !== undefined) updates.defaultHook = cleanStr(req.body.defaultHook, 140);
    if (req.body?.defaultSupportingCopy !== undefined) updates.defaultSupportingCopy = cleanStr(req.body.defaultSupportingCopy, 260);
    if (req.body?.defaultCaption !== undefined) updates.defaultCaption = cleanStr(req.body.defaultCaption, 1200);
    if (req.body?.defaultCta !== undefined) updates.defaultCta = cleanStr(req.body.defaultCta, 60);
    if (["default", "obsidian", "paper", "red"].includes(req.body?.defaultTheme)) updates.defaultTheme = req.body.defaultTheme;
    if (SAFE_HEX_RE.test(String(req.body?.defaultAccentHex || ""))) updates.defaultAccentHex = String(req.body.defaultAccentHex).toUpperCase();
    const updated = db.updateMarketingTemplate(req.params.id, updates);
    await db.flushPersistence();
    res.json({ success: true, template: updated });
  });

  apiRouter.delete("/admin/marketing/templates/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const ok = db.deleteMarketingTemplate(req.params.id);
    if (!ok) return res.status(404).json({ error: "Template not found." });
    await db.flushPersistence();
    res.json({ success: true });
  });

  apiRouter.post("/admin/marketing/templates/:id/apply", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    getOrSeedTemplates();
    const tpl = db.getMarketingTemplateById(req.params.id);
    if (!tpl) return res.status(404).json({ error: "Template not found." });
    const format: MarketingPlatformFormat = VALID_FORMATS.has(req.body?.format)
      ? (req.body.format as MarketingPlatformFormat)
      : DEFAULT_MARKETING_FORMAT;
    const item = db.createMarketingContentItem({
      title: cleanStr(req.body?.title || tpl.defaultHeadline || tpl.name, 140),
      franchise: "wednesday_inside_keedohub",
      pillar: "inside_keedohub",
      objective: "product_discovery",
      audience: "Independent music artists",
      mainMessage: tpl.defaultSupportingCopy,
      hook: tpl.defaultHook,
      headline: cleanStr(req.body?.headline || tpl.defaultHeadline, 140),
      supportingCopy: tpl.defaultSupportingCopy,
      caption: tpl.defaultCaption,
      cta: tpl.defaultCta,
      suggestedDestination: "/",
      hashtags: tpl.defaultHashtags || [],
      creativeConcept: `Created from template: ${tpl.name}`,
      imageDirection: tpl.layoutNotes || "",
      typographyNotes: "",
      preferredFormat: format,
      platformAdaptations: buildStandardPlatformAdaptations(format),
      compositionSignature: {
        designFamily: tpl.familyId,
        compositionArchetype: tpl.compositionArchetype,
        imagePlacement: "none_typo_led",
        headlinePlacement: "center_hero",
        typographyTreatment: tpl.familyId === "culture_editorial" ? "editorial_serif" : "mixed_contrast",
        backgroundTreatment:
          tpl.defaultTheme === "paper" ? "warm_paper" : tpl.defaultTheme === "red" ? "signal_red" : "obsidian_dark",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "headline_type",
        accentTreatment: "signal_red_block",
        aspectRatio: PLATFORM_FORMAT_SPECS[format].aspectRatio,
      },
      plannedDate: SAFE_DATE_RE.test(String(req.body?.plannedDate || "")) ? String(req.body.plannedDate) : undefined,
      status: "draft",
      attachedAssets: [],
      accentOverride: tpl.defaultAccentHex,
      themeOverride: tpl.defaultTheme,
      auditHistory: [
        {
          id: "maud_" + crypto.randomUUID().slice(0, 8),
          action: "created_from_template",
          actorId: String(req.user?.id || "admin"),
          actorName: String(req.user?.fullName || req.user?.email || "Admin"),
          actorRole: String(req.user?.systemRole || "admin"),
          note: `Applied template "${tpl.name}"`,
          toStatus: "draft",
          at: new Date().toISOString(),
        },
      ],
      createdBy: String(req.user?.id || "admin"),
    });
    db.updateMarketingTemplate(tpl.id, { usageCount: (tpl.usageCount || 0) + 1 });
    await db.flushPersistence();
    res.status(201).json({ success: true, item });
  });

  // =========================================================================
  // 4. NATURAL-LANGUAGE CAMPAIGN PLANNER & AI MARKETING TEAM
  // =========================================================================

  apiRouter.post("/admin/marketing/campaigns/plan", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const brief = cleanStr(req.body?.brief, 800);
      if (!brief) return res.status(400).json({ error: "Describe your campaign goal first." });
      const brand = getOrInitBrandGovernance();
      const plan = await generateCampaignPlan({
        brief,
        weeks: Number(req.body?.weeks) || 2,
        startDate: req.body?.startDate,
        objective: req.body?.objective as MarketingContentObjective | undefined,
        audience: cleanStr(req.body?.audience || "", 220),
        brand,
      });

      const persist = Boolean(req.body?.persist);
      if (!persist) {
        return res.json({ success: true, persisted: false, plan });
      }

      const campaign = db.createMarketingCampaign({
        name: plan.campaign.name,
        theme: plan.campaign.theme,
        objective: plan.campaign.objective,
        audience: plan.campaign.audience,
        keyMessage: plan.campaign.keyMessage,
        description: `${plan.campaign.description}\n\nCreative direction: ${plan.campaign.creativeDirection}`,
        startDate: plan.campaign.startDate,
        endDate: plan.campaign.endDate,
        status: "draft",
        accentHex: "#FF1E1E",
        createdBy: String(req.user?.id || "admin"),
      });

      const createdItems = plan.posts.map((p) =>
        db.createMarketingContentItem({
          title: p.title,
          weekNumber: p.weekNumber,
          dayLabel: p.dayLabel,
          franchise: p.franchise,
          pillar: p.pillar,
          objective: p.objective,
          audience: plan.campaign.audience,
          mainMessage: p.supportingCopy,
          hook: p.hook,
          headline: p.headline,
          supportingCopy: p.supportingCopy,
          caption: p.caption,
          cta: p.cta,
          suggestedDestination: "/",
          hashtags: p.hashtags,
          creativeConcept: p.carouselConcept || p.storyAdaptation || plan.campaign.creativeDirection,
          imageDirection: "",
          typographyNotes: "",
          preferredFormat: p.preferredFormat,
          platformAdaptations: buildStandardPlatformAdaptations(p.preferredFormat),
          compositionSignature: {
            designFamily: p.designFamily,
            compositionArchetype: p.compositionArchetype,
            imagePlacement: "none_typo_led",
            headlinePlacement: "center_hero",
            typographyTreatment: p.designFamily === "culture_editorial" ? "editorial_serif" : "mixed_contrast",
            backgroundTreatment:
              p.themeOverride === "paper" ? "warm_paper" : p.themeOverride === "red" ? "signal_red" : "obsidian_dark",
            layeringApproach: "flat_editorial",
            mainFocalPoint: "headline_type",
            accentTreatment: "signal_red_block",
            aspectRatio: PLATFORM_FORMAT_SPECS[p.preferredFormat].aspectRatio,
          },
          campaignId: campaign.id,
          plannedDate: p.plannedDate,
          suggestedPublishTime: MARKETING_FRANCHISES.find((f) => f.id === p.franchise)?.defaultTime || "10:30 WAT",
          status: "draft",
          attachedAssets: [],
          themeOverride: p.themeOverride,
          auditHistory: [
            {
              id: "maud_" + crypto.randomUUID().slice(0, 8),
              action: "planned_from_brief",
              actorId: String(req.user?.id || "admin"),
              actorName: String(req.user?.fullName || req.user?.email || "Admin"),
              actorRole: String(req.user?.systemRole || "admin"),
              note: `Campaign Planner (${plan.source})`,
              toStatus: "draft",
              at: new Date().toISOString(),
            },
          ],
          createdBy: String(req.user?.id || "admin"),
        })
      );

      await db.flushPersistence();
      writeAudit(req, "marketing_campaign_planned", "marketing_campaign", campaign.id, {
        source: plan.source,
        postsCreated: createdItems.length,
      });

      res.status(201).json({
        success: true,
        persisted: true,
        plan,
        campaign,
        items: createdItems,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to plan campaign." });
    }
  });

  apiRouter.post("/admin/marketing/ai-team/run", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const role = String(req.body?.role || "");
    if (!VALID_AI_ROLES.has(role)) {
      return res.status(400).json({ error: "Invalid AI marketing team role." });
    }
    const linkedId = req.body?.itemId || req.body?.contentItemId;
    const item = linkedId ? db.getMarketingContentItemById(String(linkedId)) : undefined;
    const brand = getOrInitBrandGovernance();
    const result = await runAiMarketingTeamRole({
      role: role as MarketingAiAgentRole,
      item,
      brief: cleanStr(req.body?.brief || "", 600),
      brand,
      allItems: db.getMarketingContentItems(),
    });
    res.json({ success: true, ...result });
  });

  apiRouter.post("/admin/marketing/items/:id/qc", requireAuth, requireAdmin(), (req, res) => {
    const item = db.getMarketingContentItemById(req.params.id);
    if (!item) return res.status(404).json({ error: "Marketing content item not found." });
    const brand = getOrInitBrandGovernance();
    const report = runMarketingQualityControl({
      item,
      allItems: db.getMarketingContentItems(),
      brand,
    });
    res.json({ success: true, report });
  });

  // =========================================================================
  // 5. AI VISUAL GENERATION (HONEST 503 WHEN GEMINI_API_KEY UNCONFIGURED)
  // =========================================================================

  apiRouter.post("/admin/marketing/items/:id/generate-visual", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const item = db.getMarketingContentItemById(req.params.id);
    if (!item) return res.status(404).json({ error: "Marketing content item not found." });

    const format: MarketingPlatformFormat = VALID_FORMATS.has(req.body?.format)
      ? (req.body.format as MarketingPlatformFormat)
      : item.preferredFormat || DEFAULT_MARKETING_FORMAT;
    const spec = PLATFORM_FORMAT_SPECS[format];
    const userDirection = cleanStr(req.body?.prompt || item.imageDirection || item.creativeConcept, 500);

    const prompt = [
      "Original editorial photography / atmospheric music-culture background artwork.",
      userDirection || `Visual backdrop capturing the mood of: ${item.title}.`,
      "Color mood: obsidian charcoal, warm natural highlights, tasteful signal red (#FF1E1E) accents where organic.",
      "STRICT RULE: ZERO text, ZERO letters, ZERO words, ZERO watermarks, ZERO logos (KeedoHub renders official logos and typography separately).",
    ].join(" ");

    const aspect: "1:1" | "4:5" | "16:9" | "9:16" = spec.aspectRatio;
    const genRes = await generateGeminiCoverArtwork({
      prompt,
      aspectRatio: aspect,
      timeoutMs: 45_000,
    });

    if (genRes.ok === false) {
      const failed = genRes as {
        ok: false;
        configured: boolean;
        code: string;
        status: number;
        error: string;
      };
      return res.status(failed.configured ? failed.status || 502 : 503).json({
        success: false,
        configured: failed.configured,
        code: failed.code,
        error: failed.error,
      });
    }

    const stored = storeMarketingMediaBuffer({
      buffer: genRes.buffer,
      ext: genRes.mimeType.includes("jpeg") ? "jpg" : genRes.mimeType.includes("webp") ? "webp" : "png",
      prefix: "ai_visual",
    });

    const media = db.createMarketingGeneratedMedia({
      linkedItemId: item.id,
      campaignId: item.campaignId,
      label: `AI Visual — ${item.title.slice(0, 60)}`,
      source: "ai_image",
      providerName: "gemini",
      model: genRes.model || getGeminiImageModel(),
      promptSummary: userDirection.slice(0, 200),
      storageKey: stored.storageKey,
      mimeType: genRes.mimeType,
      sizeBytes: stored.sizeBytes,
      width: spec.width,
      height: spec.height,
      sha256: stored.sha256,
      isBrandVerified: true,
      createdBy: String(req.user?.id || "admin"),
    });

    await db.flushPersistence();
    writeAudit(req, "marketing_ai_visual_generated", "marketing_generated_media", media.id, {
      itemId: item.id,
      model: media.model,
    });

    res.status(201).json({
      success: true,
      media,
      fileUrl: `/api/admin/marketing/media/${encodeURIComponent(media.id)}/file`,
    });
  });

  apiRouter.get("/admin/marketing/media", requireAuth, requireAdmin(), (_req, res) => {
    const media = db.getMarketingGeneratedMedia().map((m) => ({
      ...m,
      fileUrl: `/api/admin/marketing/media/${encodeURIComponent(m.id)}/file`,
    }));
    res.json({ success: true, media });
  });

  apiRouter.get("/admin/marketing/media/:id/file", requireAuth, requireAdmin(), (req, res) => {
    const media = db.getMarketingGeneratedMediaById(req.params.id);
    if (!media) return res.status(404).json({ error: "Media file not found." });
    const fullPath = resolveMarketingMediaPath(media.storageKey);
    if (!fullPath) return res.status(404).json({ error: "Stored media file unavailable." });
    res.setHeader("Content-Type", media.mimeType || "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    return res.send(fs.readFileSync(fullPath));
  });

  // =========================================================================
  // 6. REAL MULTI-SLIDE CAROUSELS + ZIP EXPORT
  // =========================================================================

  apiRouter.get("/admin/marketing/carousels", requireAuth, requireAdmin(), (_req, res) => {
    res.json({ success: true, carousels: db.getMarketingCarousels() });
  });

  apiRouter.post("/admin/marketing/carousels", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const title = cleanStr(req.body?.title, 120);
      if (!title) return res.status(400).json({ error: "Carousel title is required." });
      const rawSlides: any[] = Array.isArray(req.body?.slides) ? req.body.slides : [];
      const slides: MarketingCarouselSlide[] =
        rawSlides.length > 0
          ? rawSlides.slice(0, 10).map((s, idx) => ({
              id: cleanStr(s?.id || "slide_" + crypto.randomUUID().slice(0, 8), 40),
              order: idx,
              role: ["cover", "point", "proof", "summary", "cta"].includes(s?.role) ? s.role : idx === 0 ? "cover" : "point",
              hook: cleanStr(s?.hook || "", 120),
              headline: cleanStr(s?.headline || `Slide ${idx + 1}`, 120),
              bodyCopy: cleanStr(s?.bodyCopy || "", 320),
              cta: s?.cta ? cleanStr(s.cta, 48) : undefined,
              themeOverride: ["default", "obsidian", "paper", "red"].includes(s?.themeOverride) ? s.themeOverride : "default",
              accentOverride: SAFE_HEX_RE.test(String(s?.accentOverride || "")) ? String(s.accentOverride).toUpperCase() : undefined,
              compositionArchetype: s?.compositionArchetype || undefined,
              imageUrl: s?.imageUrl && isSafeAssetUrl(String(s.imageUrl)) ? String(s.imageUrl).slice(0, 500) : undefined,
              layoutNotes: cleanStr(s?.layoutNotes || "", 200),
            }))
          : [
              {
                id: "slide_cover",
                order: 0,
                role: "cover",
                hook: "Swipe Guide · 01 / 04",
                headline: title,
                bodyCopy: "A quick breakdown designed for independent music artists.",
                cta: "Swipe Next ->",
                themeOverride: "paper",
              },
              {
                id: "slide_p1",
                order: 1,
                role: "point",
                hook: "02 / 04 · Key Point",
                headline: "Lock Your Assets Early",
                bodyCopy: "Attach master WAV audio and 3000px artwork before announcement week.",
                themeOverride: "obsidian",
              },
              {
                id: "slide_p2",
                order: 2,
                role: "point",
                hook: "03 / 04 · Consistency",
                headline: "Keep One Recognizable Identity",
                bodyCopy: "Use your approved palette and type rules across every format.",
                themeOverride: "obsidian",
              },
              {
                id: "slide_cta",
                order: 3,
                role: "cta",
                hook: "04 / 04 · Next Step",
                headline: "Run Every Release From One Desk",
                bodyCopy: "Explore KeedoHub to organize releases, press kits, and campaign content.",
                cta: "Explore KeedoHub",
                themeOverride: "red",
              },
            ];

      const carousel = db.createMarketingCarousel({
        title,
        campaignId: req.body?.campaignId ? cleanStr(req.body.campaignId, 64) : undefined,
        linkedItemId: req.body?.linkedItemId ? cleanStr(req.body.linkedItemId, 64) : undefined,
        familyId: req.body?.familyId || "culture_editorial",
        format: VALID_FORMATS.has(req.body?.format) ? (req.body.format as MarketingPlatformFormat) : "ig_carousel_4x5",
        sharedAccentHex: SAFE_HEX_RE.test(String(req.body?.sharedAccentHex || ""))
          ? String(req.body.sharedAccentHex).toUpperCase()
          : "#FF1E1E",
        sharedTheme: ["default", "obsidian", "paper", "red"].includes(req.body?.sharedTheme)
          ? req.body.sharedTheme
          : "obsidian",
        caption: cleanStr(req.body?.caption || "", 1500),
        hashtags: cleanList(req.body?.hashtags, 10, 40).map((h) => (h.startsWith("#") ? h : `#${h}`)),
        slides,
        status: "draft",
        createdBy: String(req.user?.id || "admin"),
      });
      await db.flushPersistence();
      writeAudit(req, "marketing_carousel_created", "marketing_carousel", carousel.id, {
        slides: carousel.slides.length,
      });
      res.status(201).json({ success: true, carousel });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to create carousel." });
    }
  });

  apiRouter.patch("/admin/marketing/carousels/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const existing = db.getMarketingCarouselById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Carousel not found." });
    const updates: Record<string, any> = { updatedBy: String(req.user?.id || "admin") };
    if (req.body?.title !== undefined) updates.title = cleanStr(req.body.title, 120) || existing.title;
    if (req.body?.familyId) updates.familyId = req.body.familyId;
    if (VALID_FORMATS.has(req.body?.format)) updates.format = req.body.format;
    if (SAFE_HEX_RE.test(String(req.body?.sharedAccentHex || ""))) updates.sharedAccentHex = String(req.body.sharedAccentHex).toUpperCase();
    if (["default", "obsidian", "paper", "red"].includes(req.body?.sharedTheme)) updates.sharedTheme = req.body.sharedTheme;
    if (req.body?.caption !== undefined) updates.caption = cleanStr(req.body.caption, 1500);
    if (Array.isArray(req.body?.hashtags)) {
      updates.hashtags = cleanList(req.body.hashtags, 10, 40).map((h) => (h.startsWith("#") ? h : `#${h}`));
    }
    if (["draft", "in_review", "approved", "exported"].includes(req.body?.status)) {
      updates.status = req.body.status;
    }
    if (Array.isArray(req.body?.slides)) {
      updates.slides = req.body.slides.slice(0, 10).map((s: any, idx: number) => ({
        id: cleanStr(s?.id || "slide_" + crypto.randomUUID().slice(0, 8), 40),
        order: idx,
        role: ["cover", "point", "proof", "summary", "cta"].includes(s?.role) ? s.role : "point",
        hook: cleanStr(s?.hook || "", 120),
        headline: cleanStr(s?.headline || `Slide ${idx + 1}`, 120),
        bodyCopy: cleanStr(s?.bodyCopy || "", 320),
        cta: s?.cta ? cleanStr(s.cta, 48) : undefined,
        themeOverride: ["default", "obsidian", "paper", "red"].includes(s?.themeOverride) ? s.themeOverride : "default",
        accentOverride: SAFE_HEX_RE.test(String(s?.accentOverride || "")) ? String(s.accentOverride).toUpperCase() : undefined,
        compositionArchetype: s?.compositionArchetype || undefined,
        imageUrl: s?.imageUrl && isSafeAssetUrl(String(s.imageUrl)) ? String(s.imageUrl).slice(0, 500) : undefined,
        layoutNotes: cleanStr(s?.layoutNotes || "", 200),
      }));
    }
    const updated = db.updateMarketingCarousel(req.params.id, updates);
    await db.flushPersistence();
    res.json({ success: true, carousel: updated });
  });

  apiRouter.delete("/admin/marketing/carousels/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const ok = db.deleteMarketingCarousel(req.params.id);
    if (!ok) return res.status(404).json({ error: "Carousel not found." });
    await db.flushPersistence();
    res.json({ success: true });
  });

  apiRouter.get("/admin/marketing/carousels/:id/slides/:slideIndex/render", requireAuth, requireAdmin(), async (req, res) => {
    try {
      const carousel = db.getMarketingCarouselById(req.params.id);
      if (!carousel) return res.status(404).json({ error: "Carousel not found." });
      const idx = Number(req.params.slideIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= carousel.slides.length) {
        return res.status(404).json({ error: "Slide index out of range." });
      }
      const rendered = await renderCarouselSlidePng(carousel, idx, req.query.safeZones === "1");
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=15");
      return res.send(rendered.buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to render carousel slide." });
    }
  });

  apiRouter.get("/admin/marketing/carousels/:id/export-zip", requireAuth, requireAdmin(), async (req, res) => {
    try {
      const carousel = db.getMarketingCarouselById(req.params.id);
      if (!carousel) return res.status(404).json({ error: "Carousel not found." });
      const exported = await exportCarouselAsZip(carousel);
      db.updateMarketingCarousel(carousel.id, {
        status: "exported",
        exportedAt: new Date().toISOString(),
      });
      await db.flushPersistence();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `attachment; filename="${exported.fileName}"`);
      return res.send(exported.buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to export carousel ZIP." });
    }
  });

  // =========================================================================
  // 7. MOTION & VIDEO STUDIO (REAL FFMPEG MP4 RENDERING)
  // =========================================================================

  apiRouter.get("/admin/marketing/motion", requireAuth, requireAdmin(), (_req, res) => {
    res.json({
      success: true,
      ffmpegAvailable: isFfmpegAvailable(),
      concepts: MOTION_CONCEPT_PRESETS,
      assets: db.getMarketingMotionAssets().map((m) => ({
        ...m,
        videoUrl: m.hasRenderedVideo
          ? `/api/admin/marketing/motion/${encodeURIComponent(m.id)}/file`
          : undefined,
      })),
    });
  });

  apiRouter.post("/admin/marketing/motion", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const title = cleanStr(req.body?.title, 120);
    if (!title) return res.status(400).json({ error: "Motion asset title is required." });
    const concept = VALID_MOTION_CONCEPTS.has(req.body?.concept)
      ? (req.body.concept as MarketingMotionConceptId)
      : "kinetic_typography";
    const format: MarketingPlatformFormat = VALID_FORMATS.has(req.body?.format)
      ? (req.body.format as MarketingPlatformFormat)
      : "ig_story_9x16";

    const asset = db.createMarketingMotionAsset({
      title,
      concept,
      format,
      durationSec: Math.max(4, Math.min(24, Math.round(Number(req.body?.durationSec) || 8))),
      campaignId: req.body?.campaignId ? cleanStr(req.body.campaignId, 64) : undefined,
      linkedItemId: req.body?.linkedItemId ? cleanStr(req.body.linkedItemId, 64) : undefined,
      headline: cleanStr(req.body?.headline || title, 120),
      hook: cleanStr(req.body?.hook || "KEEDOHUB", 120),
      bodyLines: cleanList(req.body?.bodyLines, 4, 140),
      cta: cleanStr(req.body?.cta || "Explore KeedoHub", 50),
      themeOverride: ["default", "obsidian", "paper", "red"].includes(req.body?.themeOverride)
        ? req.body.themeOverride
        : "obsidian",
      accentHex: SAFE_HEX_RE.test(String(req.body?.accentHex || ""))
        ? String(req.body.accentHex).toUpperCase()
        : "#FF1E1E",
      storyboardNotes: cleanStr(req.body?.storyboardNotes || "", 400),
      status: "planned",
      hasRenderedVideo: false,
      rendererEngine: "none",
      createdBy: String(req.user?.id || "admin"),
    });
    await db.flushPersistence();
    res.status(201).json({ success: true, asset });
  });

  apiRouter.post("/admin/marketing/motion/:id/render", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const asset = db.getMarketingMotionAssetById(req.params.id);
    if (!asset) return res.status(404).json({ error: "Motion asset not found." });

    const rendered = await renderMotionAssetMp4(asset);
    if (rendered.ok === false) {
      const failed = rendered as { ok: false; code: string; error: string };
      db.updateMarketingMotionAsset(asset.id, {
        renderError: failed.error,
      });
      await db.flushPersistence();
      return res.status(failed.code === "FFMPEG_UNAVAILABLE" ? 503 : 500).json({
        success: false,
        code: failed.code,
        error: failed.error,
      });
    }

    const updated = db.updateMarketingMotionAsset(asset.id, {
      status: "rendered",
      hasRenderedVideo: true,
      storageKey: rendered.storageKey,
      mimeType: rendered.mimeType,
      sizeBytes: rendered.sizeBytes,
      width: rendered.width,
      height: rendered.height,
      rendererEngine: "ffmpeg",
      renderedAt: new Date().toISOString(),
      renderError: undefined,
    });
    await db.flushPersistence();
    writeAudit(req, "marketing_motion_rendered", "marketing_motion_asset", asset.id, {
      sizeBytes: rendered.sizeBytes,
      width: rendered.width,
      height: rendered.height,
    });
    res.json({
      success: true,
      asset: {
        ...updated,
        videoUrl: `/api/admin/marketing/motion/${encodeURIComponent(asset.id)}/file`,
      },
    });
  });

  apiRouter.get("/admin/marketing/motion/:id/file", requireAuth, requireAdmin(), (req, res) => {
    const asset = db.getMarketingMotionAssetById(req.params.id);
    if (!asset || !asset.hasRenderedVideo || !asset.storageKey) {
      return res.status(404).json({ error: "Rendered motion video not available." });
    }
    const fullPath = resolveMarketingMediaPath(asset.storageKey);
    if (!fullPath) return res.status(404).json({ error: "Stored video file unavailable." });
    if (req.query.download === "1") {
      db.updateMarketingMotionAsset(asset.id, {
        status: "exported",
        exportedAt: new Date().toISOString(),
      });
      const fname = `${asset.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "motion"}.mp4`;
      res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
    }
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    return res.send(fs.readFileSync(fullPath));
  });

  apiRouter.delete("/admin/marketing/motion/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const ok = db.deleteMarketingMotionAsset(req.params.id);
    if (!ok) return res.status(404).json({ error: "Motion asset not found." });
    await db.flushPersistence();
    res.json({ success: true });
  });

  // =========================================================================
  // 8. PUBLISHING DESK (HONEST INTEGRATIONS + REAL MANUAL HANDOFF)
  // =========================================================================

  apiRouter.get("/admin/marketing/integrations/status", requireAuth, requireAdmin(), (_req, res) => {
    res.json({ success: true, integrations: getMarketingIntegrationStatuses() });
  });

  apiRouter.get("/admin/marketing/publishing", requireAuth, requireAdmin(), (_req, res) => {
    res.json({
      success: true,
      jobs: db.getMarketingPublishJobs(),
      integrations: getMarketingIntegrationStatuses(),
    });
  });

  apiRouter.post("/admin/marketing/publishing/jobs", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const contentItemId = cleanStr(req.body?.contentItemId, 64);
    const item = db.getMarketingContentItemById(contentItemId);
    if (!item) return res.status(404).json({ error: "Linked marketing post not found." });
    const channel = VALID_CHANNELS.has(req.body?.channel)
      ? (req.body.channel as MarketingPublishChannel)
      : "facebook_page";
    const integrations = getMarketingIntegrationStatuses();
    const channelInfo = integrations.find((i) => i.id === channel);
    const format: MarketingPlatformFormat = VALID_FORMATS.has(req.body?.format)
      ? (req.body.format as MarketingPlatformFormat)
      : item.preferredFormat || DEFAULT_MARKETING_FORMAT;

    const job = db.createMarketingPublishJob({
      contentItemId: item.id,
      contentTitle: item.title,
      channel,
      format,
      caption: cleanStr(req.body?.caption || item.caption, 2200),
      hashtags: Array.isArray(req.body?.hashtags) ? cleanList(req.body.hashtags, 12, 40) : item.hashtags || [],
      destinationUrl: cleanStr(req.body?.destinationUrl || item.suggestedDestination || "/", 260),
      scheduledFor: req.body?.scheduledFor ? cleanStr(req.body.scheduledFor, 40) : undefined,
      status: VALID_PUBLISH_STATUSES.has(req.body?.status)
        ? (req.body.status === "published" ? "draft" : (req.body.status as MarketingPublishJobStatus))
        : "ready_for_review",
      publishMode: channelInfo?.connected ? "api_connected" : "manual_handoff",
      notes: cleanStr(req.body?.notes || "", 300),
      createdBy: String(req.user?.id || "admin"),
    });
    await db.flushPersistence();
    res.status(201).json({ success: true, job });
  });

  apiRouter.patch("/admin/marketing/publishing/jobs/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const job = db.getMarketingPublishJobById(req.params.id);
    if (!job) return res.status(404).json({ error: "Publish job not found." });
    const updates: Record<string, any> = { updatedBy: String(req.user?.id || "admin") };
    if (req.body?.caption !== undefined) updates.caption = cleanStr(req.body.caption, 2200);
    if (req.body?.scheduledFor !== undefined) updates.scheduledFor = cleanStr(req.body.scheduledFor, 40);
    if (req.body?.notes !== undefined) updates.notes = cleanStr(req.body.notes, 300);
    if (VALID_PUBLISH_STATUSES.has(req.body?.status)) {
      const next = req.body.status as MarketingPublishJobStatus;
      // Never mark Published without either confirmed remote ID or explicit manual confirmation flag
      if (next === "published" && !job.externalPostId && !req.body?.confirmedManuallyPublished) {
        return res.status(400).json({
          error: "A job can only be marked Published after API confirmation or explicit manual publish confirmation.",
        });
      }
      updates.status = next;
      if (next === "approved") {
        updates.approvedBy = String(req.user?.fullName || req.user?.email || "Admin");
        updates.approvedAt = new Date().toISOString();
      }
      if (next === "published") {
        updates.confirmedAt = new Date().toISOString();
      }
    }
    const updated = db.updateMarketingPublishJob(job.id, updates);
    await db.flushPersistence();
    res.json({ success: true, job: updated });
  });

  apiRouter.post("/admin/marketing/publishing/jobs/:id/publish", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const job = db.getMarketingPublishJobById(req.params.id);
    if (!job) return res.status(404).json({ error: "Publish job not found." });
    if (job.status !== "approved" && job.status !== "scheduled") {
      return res.status(400).json({
        error: "Human approval is required before publishing. Approve this job first.",
      });
    }

    const integrations = getMarketingIntegrationStatuses();
    const channelInfo = integrations.find((i) => i.id === job.channel);

    if (job.channel === "whatsapp_status" || !channelInfo?.connected) {
      db.updateMarketingPublishJob(job.id, {
        status: "manual_share",
        publishMode: "manual_handoff",
        notes:
          job.channel === "whatsapp_status"
            ? "Ready for guided mobile WhatsApp Status handoff."
            : `${job.channel.replace(/_/g, " ")} is not connected — use manual share handoff.`,
      });
      await db.flushPersistence();
      return res.status(503).json({
        success: false,
        code: "INTEGRATION_NOT_CONNECTED",
        error:
          job.channel === "whatsapp_status"
            ? "WhatsApp Status does not support silent automated posting. Use the manual phone handoff."
            : `${channelInfo?.label || job.channel} is not connected. Switched job to Manual Share without marking it Published.`,
      });
    }

    // Attempt real Meta Graph API publishing for Facebook Page when configured
    if (job.channel === "facebook_page") {
      try {
        const token = process.env.META_PAGE_ACCESS_TOKEN!.trim();
        const pageId = process.env.META_PAGE_ID!.trim();
        const msg = [job.caption, job.hashtags.join(" ")].filter(Boolean).join("\n\n");
        const metaRes = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(pageId)}/feed`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: msg,
            access_token: token,
          }),
        });
        const metaJson = (await metaRes.json().catch(() => ({}))) as any;
        if (!metaRes.ok || !metaJson.id) {
          const errMsg = metaJson?.error?.message || `Meta Graph API returned HTTP ${metaRes.status}`;
          db.updateMarketingPublishJob(job.id, {
            status: "failed",
            errorMessage: errMsg,
          });
          await db.flushPersistence();
          return res.status(502).json({ success: false, code: "META_PUBLISH_FAILED", error: errMsg });
        }
        const confirmed = db.updateMarketingPublishJob(job.id, {
          status: "published",
          externalPostId: String(metaJson.id),
          confirmedAt: new Date().toISOString(),
          errorMessage: undefined,
        });
        await db.flushPersistence();
        return res.json({ success: true, job: confirmed });
      } catch (err: any) {
        const errMsg = err?.message || "Network error contacting Meta Graph API.";
        db.updateMarketingPublishJob(job.id, { status: "failed", errorMessage: errMsg });
        await db.flushPersistence();
        return res.status(502).json({ success: false, code: "META_PUBLISH_FAILED", error: errMsg });
      }
    }

    // Other channels with credentials detected but no automated adapter wired yet remain honest
    return res.status(501).json({
      success: false,
      code: "ADAPTER_NOT_ENABLED",
      error: `Direct automated upload for ${channelInfo.label} requires platform media-hosting verification; use Manual Share for now.`,
    });
  });

  apiRouter.delete("/admin/marketing/publishing/jobs/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const ok = db.deleteMarketingPublishJob(req.params.id);
    if (!ok) return res.status(404).json({ error: "Publish job not found." });
    await db.flushPersistence();
    res.json({ success: true });
  });

  // =========================================================================
  // 9. GOOGLE SEARCH CONSOLE (HONEST, ZERO FABRICATED SEARCH DATA)
  // =========================================================================

  apiRouter.get("/admin/marketing/gsc", requireAuth, requireAdmin(), (_req, res) => {
    const integrations = getMarketingIntegrationStatuses();
    const gsc = integrations.find((i) => i.id === "google_search_console");
    res.json({
      success: true,
      connected: Boolean(gsc?.connected),
      siteUrl: process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL?.trim() || null,
      note: gsc?.connected
        ? "Search Console credentials configured. Query sync runs on demand via authorized property tokens."
        : "Google Search Console is not yet connected. No search impressions, clicks, or query rankings are displayed until real credentials are configured.",
      metrics: null,
      queries: [],
    });
  });

  // =========================================================================
  // 10. REAL MARKETING ANALYTICS (DB RECORDS ONLY — ZERO FAKE CHARTS)
  // =========================================================================

  apiRouter.get("/admin/marketing/analytics", requireAuth, requireAdmin(), (_req, res) => {
    const campaigns = db.getMarketingCampaigns();
    const items = db.getMarketingContentItems();
    const kits = db.getMarketingKits();
    const carousels = db.getMarketingCarousels();
    const motionAssets = db.getMarketingMotionAssets();
    const publishJobs = db.getMarketingPublishJobs();
    const generatedMedia = db.getMarketingGeneratedMedia();
    const integrations = getMarketingIntegrationStatuses();

    const byStatus: Record<string, number> = {};
    const byFamily: Record<string, number> = {};
    const byCampaign: Array<{ id: string; name: string; status: string; posts: number; approved: number; published: number }> = [];

    for (const i of items) {
      byStatus[i.status] = (byStatus[i.status] || 0) + 1;
      const fam = i.compositionSignature?.designFamily || "unknown";
      byFamily[fam] = (byFamily[fam] || 0) + 1;
    }

    for (const c of campaigns) {
      const linked = items.filter((i) => i.campaignId === c.id);
      byCampaign.push({
        id: c.id,
        name: c.name,
        status: c.status,
        posts: linked.length,
        approved: linked.filter((i) => i.status === "approved" || i.status === "scheduled").length,
        published: linked.filter((i) => i.status === "published").length,
      });
    }

    const byChannel: Record<string, { total: number; published: number; manual: number; failed: number }> = {};
    for (const j of publishJobs) {
      if (!byChannel[j.channel]) byChannel[j.channel] = { total: 0, published: 0, manual: 0, failed: 0 };
      byChannel[j.channel].total++;
      if (j.status === "published") byChannel[j.channel].published++;
      if (j.status === "manual_share") byChannel[j.channel].manual++;
      if (j.status === "failed") byChannel[j.channel].failed++;
    }

    res.json({
      success: true,
      reportingSource: "KeedoHub internal marketing database",
      lastRefreshedAt: new Date().toISOString(),
      internalMetrics: {
        totalCampaigns: campaigns.length,
        activeCampaigns: campaigns.filter((c) => c.status === "active").length,
        totalPosts: items.length,
        approvedPosts: items.filter((i) => i.status === "approved" || i.status === "scheduled").length,
        publishedPosts: items.filter((i) => i.status === "published").length,
        kitsCount: kits.length,
        carouselsCount: carousels.length,
        exportedCarouselsCount: carousels.filter((c) => c.status === "exported").length,
        motionAssetsCount: motionAssets.length,
        renderedVideosCount: motionAssets.filter((m) => m.hasRenderedVideo).length,
        aiGeneratedImagesCount: generatedMedia.filter((m) => m.source === "ai_image").length,
        publishJobsCount: publishJobs.length,
        byStatus,
        byFamily,
        byCampaign,
        byChannel,
      },
      externalMetricsAvailable: {
        platformEngagement: integrations.some((i) => i.category === "publishing" && i.connected),
        audienceReach: false,
        websiteTraffic: false,
        searchPerformance: Boolean(integrations.find((i) => i.id === "google_search_console")?.connected),
        note: "External reach, engagement, traffic, and search metrics are shown as unavailable until official platform APIs are connected.",
      },
    });
  });
}
