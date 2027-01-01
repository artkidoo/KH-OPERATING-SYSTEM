import crypto from "node:crypto";
import type { Router, Response, NextFunction } from "express";
import { db } from "../db";
import { isSafeAssetUrl } from "../security/guards";
import { runSeoAudit } from "../seo/seoService";
import {
  DEFAULT_MARKETING_FORMAT,
  KH_MARKETING_ROADMAP_POSTURE,
  MARKETING_ARCHETYPES,
  MARKETING_DESIGN_FAMILIES,
  MARKETING_FRANCHISES,
  MARKETING_PILLARS,
  PLATFORM_FORMAT_SPECS,
  STARTER_IDEA_BANK,
  analyzeCompositionSimilarity,
  buildAutoPreparedCopyFallback,
  buildStandardPlatformAdaptations,
  buildStarterMarketingProgramme,
} from "../domain/khMarketingEngine";
import {
  generateGeminiContent,
  isGeminiConfigured,
} from "../ai/geminiClient";
import {
  renderMarketingContactSheetPng,
  renderMarketingItemPng,
} from "../domain/khMarketingRenderer";
import { registerKhMarketingOSRoutes } from "./khMarketingOSRoutes";
import type {
  MarketingAssetReference,
  MarketingAuditEntry,
  MarketingCompositionSignature,
  MarketingContentObjective,
  MarketingContentPillar,
  MarketingContentStatus,
  MarketingEditorialFranchise,
  MarketingPlatformFormat,
} from "../../src/types";

export interface KhMarketingRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (roles?: string[]) => (req: any, res: Response, next: NextFunction) => void;
  isFullSystemAdmin: (role?: string) => boolean;
}

const VALID_FRANCHISES = new Set<string>(MARKETING_FRANCHISES.map((f) => f.id));
const VALID_PILLARS = new Set<string>(MARKETING_PILLARS.map((p) => p.id));
const VALID_OBJECTIVES = new Set<string>([
  "awareness",
  "education",
  "engagement",
  "community",
  "trust",
  "product_discovery",
  "conversion",
]);
const VALID_STATUSES = new Set<string>([
  "idea",
  "draft",
  "in_review",
  "approved",
  "scheduled",
  "published",
  "archived",
]);
const VALID_FORMATS = new Set<string>(Object.keys(PLATFORM_FORMAT_SPECS));
const VALID_FAMILIES = new Set<string>(MARKETING_DESIGN_FAMILIES.map((f) => f.id));
const VALID_ARCHETYPES = new Set<string>(MARKETING_ARCHETYPES.map((a) => a.id));
const VALID_THEMES = new Set<string>(["default", "obsidian", "paper", "red"]);
const SAFE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_HEX_RE = /^#[0-9a-fA-F]{6}$/;

function cleanStr(val: unknown, max: number): string {
  return String(val ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, max);
}

function cleanMultiline(val: unknown, max: number): string {
  return String(val ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

function makeAudit(
  req: any,
  action: string,
  extra?: { note?: string; fromStatus?: MarketingContentStatus; toStatus?: MarketingContentStatus }
): MarketingAuditEntry {
  return {
    id: "maud_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
    action,
    actorId: String(req.user?.id || "admin"),
    actorName: String(req.user?.fullName || req.user?.email || "Admin"),
    actorRole: String(req.user?.systemRole || "admin"),
    note: extra?.note ? cleanStr(extra.note, 300) : undefined,
    fromStatus: extra?.fromStatus,
    toStatus: extra?.toStatus,
    at: new Date().toISOString(),
  };
}

function sanitizeSignature(raw: any, fallback?: MarketingCompositionSignature): MarketingCompositionSignature {
  const base: MarketingCompositionSignature = fallback || {
    designFamily: "culture_editorial",
    compositionArchetype: "magazine_cover",
    imagePlacement: "none_typo_led",
    headlinePlacement: "center_hero",
    typographyTreatment: "editorial_serif",
    backgroundTreatment: "warm_paper",
    layeringApproach: "flat_editorial",
    mainFocalPoint: "headline_type",
    accentTreatment: "signal_red_block",
    aspectRatio: "4:5",
  };
  if (!raw || typeof raw !== "object") return base;
  return {
    designFamily: VALID_FAMILIES.has(raw.designFamily) ? raw.designFamily : base.designFamily,
    compositionArchetype: VALID_ARCHETYPES.has(raw.compositionArchetype)
      ? raw.compositionArchetype
      : base.compositionArchetype,
    imagePlacement: cleanStr(raw.imagePlacement || base.imagePlacement, 32) as any,
    headlinePlacement: cleanStr(raw.headlinePlacement || base.headlinePlacement, 32) as any,
    typographyTreatment: cleanStr(raw.typographyTreatment || base.typographyTreatment, 32) as any,
    backgroundTreatment: cleanStr(raw.backgroundTreatment || base.backgroundTreatment, 32) as any,
    layeringApproach: cleanStr(raw.layeringApproach || base.layeringApproach, 32) as any,
    mainFocalPoint: cleanStr(raw.mainFocalPoint || base.mainFocalPoint, 32) as any,
    accentTreatment: cleanStr(raw.accentTreatment || base.accentTreatment, 32) as any,
    aspectRatio:
      raw.aspectRatio === "1:1" || raw.aspectRatio === "9:16" || raw.aspectRatio === "16:9" || raw.aspectRatio === "4:5"
        ? raw.aspectRatio
        : base.aspectRatio,
  };
}

function sanitizeAssets(raw: unknown): MarketingAssetReference[] {
  if (!Array.isArray(raw)) return [];
  const out: MarketingAssetReference[] = [];
  for (const entry of raw.slice(0, 12)) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as any;
    const url = String(e.url || "").trim();
    if (!url || !isSafeAssetUrl(url)) continue;
    const source =
      e.source === "brand_room" || e.source === "portfolio" || e.source === "cms_journal" || e.source === "uploaded_url"
        ? e.source
        : "uploaded_url";
    out.push({
      id: cleanStr(e.id || "masset_" + crypto.randomUUID().slice(0, 8), 48),
      source,
      label: cleanStr(e.label || "Attached Asset", 120),
      url: url.slice(0, 500),
      mimeType: e.mimeType ? cleanStr(e.mimeType, 64) : undefined,
      attachedAt: typeof e.attachedAt === "string" ? e.attachedAt : new Date().toISOString(),
    });
  }
  return out;
}

function sanitizeDestination(raw: unknown): string {
  const s = cleanStr(raw || "/", 180);
  if (!s) return "/";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (/^https?:\/\//i.test(s) && isSafeAssetUrl(s)) return s;
  return "/";
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "campaign-kit"
  );
}

export function registerKhMarketingRoutes(apiRouter: Router, deps: KhMarketingRouteDeps) {
  const { requireAuth, requireAdmin, isFullSystemAdmin } = deps;

  const requireMutationAdmin = (req: any, res: Response): boolean => {
    if (!isFullSystemAdmin(req.user?.systemRole)) {
      res.status(403).json({
        error: "Read-only support role cannot modify, approve, or schedule KH / MARKETING content.",
      });
      return false;
    }
    return true;
  };

  // =========================================================================
  // OVERVIEW & TAXONOMY
  // =========================================================================

  apiRouter.get("/admin/marketing/overview", requireAuth, requireAdmin(), (_req, res) => {
    try {
      const campaigns = db.getMarketingCampaigns();
      const kits = db.getMarketingKits();
      const items = db.getMarketingContentItems();

      const statusCounts: Record<string, number> = {
        idea: 0,
        draft: 0,
        in_review: 0,
        approved: 0,
        scheduled: 0,
        published: 0,
        archived: 0,
      };
      const franchiseCounts: Record<string, number> = {};
      const familyCounts: Record<string, number> = {};
      for (const item of items) {
        statusCounts[item.status] = (statusCounts[item.status] || 0) + 1;
        if (item.status !== "archived") {
          franchiseCounts[item.franchise] = (franchiseCounts[item.franchise] || 0) + 1;
          const fam = item.compositionSignature?.designFamily || "culture_editorial";
          familyCounts[fam] = (familyCounts[fam] || 0) + 1;
        }
      }

      const activeItems = items.filter((i) => i.status !== "archived");
      const similarityAlerts: Array<{
        itemId: string;
        title: string;
        warnings: ReturnType<typeof analyzeCompositionSimilarity>;
      }> = [];
      for (const item of activeItems.slice(0, 12)) {
        const w = analyzeCompositionSimilarity(item.compositionSignature, activeItems, item.id).filter(
          (x) => x.severity === "high" || x.severity === "warning"
        );
        if (w.length > 0) {
          similarityAlerts.push({ itemId: item.id, title: item.title, warnings: w.slice(0, 2) });
        }
      }

      res.json({
        success: true,
        summary: {
          totalCampaigns: campaigns.length,
          activeCampaigns: campaigns.filter((c) => c.status === "active").length,
          totalKits: kits.length,
          activeKits: kits.filter((k) => k.status === "active").length,
          totalItems: items.length,
          activeItems: activeItems.length,
          statusCounts,
          franchiseCounts,
          familyCounts,
          similarityAlertsCount: similarityAlerts.length,
        },
        campaigns,
        kits,
        upcomingItems: activeItems
          .filter((i) => Boolean(i.plannedDate))
          .slice(0, 10),
        similarityAlerts: similarityAlerts.slice(0, 6),
        taxonomy: {
          franchises: MARKETING_FRANCHISES,
          pillars: MARKETING_PILLARS,
          designFamilies: MARKETING_DESIGN_FAMILIES,
          archetypes: MARKETING_ARCHETYPES,
          formats: PLATFORM_FORMAT_SPECS,
          ideaBank: STARTER_IDEA_BANK,
        },
        roadmapPosture: KH_MARKETING_ROADMAP_POSTURE,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to load KH / MARKETING overview" });
    }
  });

  // =========================================================================
  // CAMPAIGNS
  // =========================================================================

  apiRouter.get("/admin/marketing/campaigns", requireAuth, requireAdmin(), (_req, res) => {
    res.json({ success: true, campaigns: db.getMarketingCampaigns() });
  });

  apiRouter.post("/admin/marketing/campaigns", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const name = cleanStr(req.body?.name, 120);
      if (!name) return res.status(400).json({ error: "Campaign name is required." });
      const startDate = SAFE_DATE_RE.test(String(req.body?.startDate || ""))
        ? String(req.body.startDate)
        : new Date().toISOString().slice(0, 10);
      const endDate = SAFE_DATE_RE.test(String(req.body?.endDate || ""))
        ? String(req.body.endDate)
        : startDate;
      const objective: MarketingContentObjective = VALID_OBJECTIVES.has(req.body?.objective)
        ? req.body.objective
        : "awareness";
      const created = db.createMarketingCampaign({
        name,
        weekNumber:
          typeof req.body?.weekNumber === "number" && req.body.weekNumber >= 1 && req.body.weekNumber <= 52
            ? Math.round(req.body.weekNumber)
            : undefined,
        theme: cleanStr(req.body?.theme || name, 140),
        objective,
        audience: cleanStr(req.body?.audience || "Independent music artists", 220),
        keyMessage: cleanMultiline(req.body?.keyMessage || "", 400),
        description: cleanMultiline(req.body?.description || "", 600),
        startDate,
        endDate,
        status:
          req.body?.status === "active" || req.body?.status === "completed" || req.body?.status === "archived"
            ? req.body.status
            : "draft",
        accentHex: SAFE_HEX_RE.test(String(req.body?.accentHex || ""))
          ? String(req.body.accentHex).toUpperCase()
          : "#FF1E1E",
        createdBy: String(req.user?.id || "admin"),
      });
      await db.flushPersistence();
      res.status(201).json({ success: true, campaign: created });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to create campaign" });
    }
  });

  apiRouter.patch("/admin/marketing/campaigns/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const existing = db.getMarketingCampaignById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Campaign not found." });
      const updates: Record<string, any> = { updatedBy: String(req.user?.id || "admin") };
      if (req.body?.name !== undefined) updates.name = cleanStr(req.body.name, 120) || existing.name;
      if (req.body?.theme !== undefined) updates.theme = cleanStr(req.body.theme, 140);
      if (VALID_OBJECTIVES.has(req.body?.objective)) updates.objective = req.body.objective;
      if (req.body?.audience !== undefined) updates.audience = cleanStr(req.body.audience, 220);
      if (req.body?.keyMessage !== undefined) updates.keyMessage = cleanMultiline(req.body.keyMessage, 400);
      if (req.body?.description !== undefined) updates.description = cleanMultiline(req.body.description, 600);
      if (SAFE_DATE_RE.test(String(req.body?.startDate || ""))) updates.startDate = req.body.startDate;
      if (SAFE_DATE_RE.test(String(req.body?.endDate || ""))) updates.endDate = req.body.endDate;
      if (["active", "draft", "completed", "archived"].includes(req.body?.status)) {
        updates.status = req.body.status;
      }
      if (SAFE_HEX_RE.test(String(req.body?.accentHex || ""))) {
        updates.accentHex = String(req.body.accentHex).toUpperCase();
      }
      const updated = db.updateMarketingCampaign(req.params.id, updates);
      await db.flushPersistence();
      res.json({ success: true, campaign: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to update campaign" });
    }
  });

  apiRouter.delete("/admin/marketing/campaigns/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const ok = db.deleteMarketingCampaign(req.params.id);
    if (!ok) return res.status(404).json({ error: "Campaign not found." });
    await db.flushPersistence();
    res.json({ success: true });
  });

  // =========================================================================
  // MARKETING KITS
  // =========================================================================

  apiRouter.get("/admin/marketing/kits", requireAuth, requireAdmin(), (_req, res) => {
    res.json({ success: true, kits: db.getMarketingKits() });
  });

  apiRouter.post("/admin/marketing/kits", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const name = cleanStr(req.body?.name, 120);
      if (!name) return res.status(400).json({ error: "Kit name is required." });
      const kit = db.createMarketingKit({
        name,
        slug: slugify(name),
        category: [
          "awareness",
          "education",
          "artist_calling",
          "product_campaign",
          "founder_journal",
          "culture_editorial",
          "custom",
        ].includes(req.body?.category)
          ? req.body.category
          : "custom",
        objective: VALID_OBJECTIVES.has(req.body?.objective) ? req.body.objective : "awareness",
        audience: cleanStr(req.body?.audience || "Independent music artists", 240),
        campaignTheme: cleanStr(req.body?.campaignTheme || name, 160),
        keyMessage: cleanMultiline(req.body?.keyMessage || "", 400),
        visualDirection: cleanMultiline(req.body?.visualDirection || "", 400),
        status: req.body?.status === "active" || req.body?.status === "archived" ? req.body.status : "draft",
        primaryPostIds: Array.isArray(req.body?.primaryPostIds)
          ? req.body.primaryPostIds.filter((s: unknown) => typeof s === "string").slice(0, 40)
          : [],
        supportingStories: Array.isArray(req.body?.supportingStories)
          ? req.body.supportingStories.map((s: unknown) => cleanStr(s, 180)).filter(Boolean).slice(0, 12)
          : [],
        carouselConcepts: Array.isArray(req.body?.carouselConcepts)
          ? req.body.carouselConcepts.map((s: unknown) => cleanStr(s, 180)).filter(Boolean).slice(0, 12)
          : [],
        reelConcepts: Array.isArray(req.body?.reelConcepts)
          ? req.body.reelConcepts.map((s: unknown) => cleanStr(s, 180)).filter(Boolean).slice(0, 12)
          : [],
        defaultCaptions: Array.isArray(req.body?.defaultCaptions)
          ? req.body.defaultCaptions.map((s: unknown) => cleanMultiline(s, 500)).filter(Boolean).slice(0, 8)
          : [],
        defaultCta: cleanStr(req.body?.defaultCta || "Discover KeedoHub", 60),
        suggestedCalendarNotes: cleanMultiline(req.body?.suggestedCalendarNotes || "", 400),
        reusableAssets: sanitizeAssets(req.body?.reusableAssets),
        createdBy: String(req.user?.id || "admin"),
      });
      await db.flushPersistence();
      res.status(201).json({ success: true, kit });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to create marketing kit" });
    }
  });

  apiRouter.patch("/admin/marketing/kits/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const existing = db.getMarketingKitById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Marketing kit not found." });
      const updates: Record<string, any> = { updatedBy: String(req.user?.id || "admin") };
      if (req.body?.name !== undefined) {
        const name = cleanStr(req.body.name, 120);
        if (name) {
          updates.name = name;
          updates.slug = slugify(name);
        }
      }
      if (VALID_OBJECTIVES.has(req.body?.objective)) updates.objective = req.body.objective;
      if (req.body?.audience !== undefined) updates.audience = cleanStr(req.body.audience, 240);
      if (req.body?.campaignTheme !== undefined) updates.campaignTheme = cleanStr(req.body.campaignTheme, 160);
      if (req.body?.keyMessage !== undefined) updates.keyMessage = cleanMultiline(req.body.keyMessage, 400);
      if (req.body?.visualDirection !== undefined) updates.visualDirection = cleanMultiline(req.body.visualDirection, 400);
      if (["active", "draft", "archived"].includes(req.body?.status)) updates.status = req.body.status;
      if (req.body?.defaultCta !== undefined) updates.defaultCta = cleanStr(req.body.defaultCta, 60);
      if (req.body?.suggestedCalendarNotes !== undefined) {
        updates.suggestedCalendarNotes = cleanMultiline(req.body.suggestedCalendarNotes, 400);
      }
      if (Array.isArray(req.body?.primaryPostIds)) {
        updates.primaryPostIds = req.body.primaryPostIds.filter((s: unknown) => typeof s === "string").slice(0, 40);
      }
      if (Array.isArray(req.body?.supportingStories)) {
        updates.supportingStories = req.body.supportingStories.map((s: unknown) => cleanStr(s, 180)).filter(Boolean).slice(0, 12);
      }
      if (Array.isArray(req.body?.carouselConcepts)) {
        updates.carouselConcepts = req.body.carouselConcepts.map((s: unknown) => cleanStr(s, 180)).filter(Boolean).slice(0, 12);
      }
      if (Array.isArray(req.body?.reelConcepts)) {
        updates.reelConcepts = req.body.reelConcepts.map((s: unknown) => cleanStr(s, 180)).filter(Boolean).slice(0, 12);
      }
      if (Array.isArray(req.body?.reusableAssets)) {
        updates.reusableAssets = sanitizeAssets(req.body.reusableAssets);
      }
      const kit = db.updateMarketingKit(req.params.id, updates);
      await db.flushPersistence();
      res.json({ success: true, kit });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to update marketing kit" });
    }
  });

  apiRouter.post("/admin/marketing/kits/:id/duplicate", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const src = db.getMarketingKitById(req.params.id);
    if (!src) return res.status(404).json({ error: "Marketing kit not found." });
    const copy = db.createMarketingKit({
      ...src,
      name: `${src.name} (Copy)`,
      slug: slugify(`${src.name}-copy-${Date.now().toString(36).slice(-4)}`),
      status: "draft",
      isStarterSeed: false,
      createdBy: String(req.user?.id || "admin"),
    });
    await db.flushPersistence();
    res.status(201).json({ success: true, kit: copy });
  });

  apiRouter.delete("/admin/marketing/kits/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const ok = db.deleteMarketingKit(req.params.id);
    if (!ok) return res.status(404).json({ error: "Marketing kit not found." });
    await db.flushPersistence();
    res.json({ success: true });
  });

  // =========================================================================
  // CONTENT ITEMS (POSTS, DRAFTS, APPROVALS, CALENDAR)
  // =========================================================================

  apiRouter.get("/admin/marketing/items", requireAuth, requireAdmin(), (req, res) => {
    const { franchise, status, campaignId, kitId, pillar, designFamily, search } = req.query as Record<string, string>;
    const q = String(search || "").trim().toLowerCase();
    const items = db.getMarketingContentItems().filter((i) => {
      if (franchise && franchise !== "all" && i.franchise !== franchise) return false;
      if (status && status !== "all" && i.status !== status) return false;
      if (campaignId && campaignId !== "all" && i.campaignId !== campaignId) return false;
      if (kitId && kitId !== "all" && i.kitId !== kitId) return false;
      if (pillar && pillar !== "all" && i.pillar !== pillar) return false;
      if (designFamily && designFamily !== "all" && i.compositionSignature?.designFamily !== designFamily) return false;
      if (q) {
        const hay = `${i.title} ${i.headline} ${i.hook} ${i.caption} ${i.mainMessage}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    res.json({ success: true, items, total: items.length });
  });

  apiRouter.get("/admin/marketing/items/:id", requireAuth, requireAdmin(), (req, res) => {
    const item = db.getMarketingContentItemById(req.params.id);
    if (!item) return res.status(404).json({ error: "Marketing content item not found." });
    const allItems = db.getMarketingContentItems();
    const similarityWarnings = analyzeCompositionSimilarity(
      item.compositionSignature,
      allItems,
      item.id
    );
    res.json({ success: true, item, similarityWarnings });
  });

  apiRouter.post("/admin/marketing/items", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const title = cleanStr(req.body?.title || req.body?.headline, 140);
      if (!title) return res.status(400).json({ error: "Title or headline is required." });

      const franchise: MarketingEditorialFranchise = VALID_FRANCHISES.has(req.body?.franchise)
        ? req.body.franchise
        : "monday_wisdom";
      const pillar: MarketingContentPillar = VALID_PILLARS.has(req.body?.pillar)
        ? req.body.pillar
        : "founder_perspective";
      const objective: MarketingContentObjective = VALID_OBJECTIVES.has(req.body?.objective)
        ? req.body.objective
        : "awareness";
      const preferredFormat: MarketingPlatformFormat = VALID_FORMATS.has(req.body?.preferredFormat)
        ? req.body.preferredFormat
        : "ig_feed_4x5";
      const initialStatus: MarketingContentStatus =
        req.body?.status === "idea" ? "idea" : "draft";
      const plannedDate = SAFE_DATE_RE.test(String(req.body?.plannedDate || ""))
        ? String(req.body.plannedDate)
        : undefined;
      const franchiseMeta = MARKETING_FRANCHISES.find((f) => f.id === franchise);
      const signature = sanitizeSignature(req.body?.compositionSignature);
      const existingAll = db.getMarketingContentItems();

      const item = db.createMarketingContentItem({
        title,
        weekNumber:
          typeof req.body?.weekNumber === "number" && req.body.weekNumber >= 1 && req.body.weekNumber <= 52
            ? Math.round(req.body.weekNumber)
            : undefined,
        dayLabel: req.body?.dayLabel ? cleanStr(req.body.dayLabel, 24) : franchiseMeta?.shortLabel,
        franchise,
        pillar,
        objective,
        audience: cleanStr(req.body?.audience || "Independent music artists", 220),
        mainMessage: cleanMultiline(req.body?.mainMessage || "", 600),
        hook: cleanStr(req.body?.hook || "", 220),
        headline: cleanStr(req.body?.headline || title, 140),
        supportingCopy: cleanMultiline(req.body?.supportingCopy || "", 360),
        caption: cleanMultiline(req.body?.caption || "", 2200),
        cta: cleanStr(req.body?.cta || "Discover KeedoHub", 60),
        suggestedDestination: sanitizeDestination(req.body?.suggestedDestination),
        hashtags: Array.isArray(req.body?.hashtags)
          ? req.body.hashtags
              .map((h: unknown) => cleanStr(h, 40).replace(/\s+/g, ""))
              .filter(Boolean)
              .map((h: string) => (h.startsWith("#") ? h : `#${h}`))
              .slice(0, 12)
          : [],
        creativeConcept: cleanMultiline(req.body?.creativeConcept || "", 500),
        imageDirection: cleanMultiline(req.body?.imageDirection || "", 400),
        typographyNotes: cleanStr(req.body?.typographyNotes || "", 240),
        preferredFormat,
        platformAdaptations: buildStandardPlatformAdaptations(
          preferredFormat,
          cleanStr(req.body?.suggestedPublishTime || franchiseMeta?.defaultTime || "09:00 WAT", 24)
        ),
        compositionSignature: signature,
        campaignId: req.body?.campaignId ? cleanStr(req.body.campaignId, 64) : undefined,
        kitId: req.body?.kitId ? cleanStr(req.body.kitId, 64) : undefined,
        plannedDate,
        suggestedPublishTime: cleanStr(
          req.body?.suggestedPublishTime || franchiseMeta?.defaultTime || "09:00 WAT",
          24
        ),
        status: initialStatus,
        attachedAssets: sanitizeAssets(req.body?.attachedAssets),
        accentOverride: SAFE_HEX_RE.test(String(req.body?.accentOverride || ""))
          ? String(req.body.accentOverride).toUpperCase()
          : undefined,
        themeOverride: VALID_THEMES.has(req.body?.themeOverride) ? req.body.themeOverride : "default",
        auditHistory: [makeAudit(req, "created", { toStatus: initialStatus })],
        createdBy: String(req.user?.id || "admin"),
      });

      await db.flushPersistence();
      const similarityWarnings = analyzeCompositionSimilarity(
        item.compositionSignature,
        existingAll,
        item.id
      );
      res.status(201).json({ success: true, item, similarityWarnings });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to create content item" });
    }
  });

  apiRouter.patch("/admin/marketing/items/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const existing = db.getMarketingContentItemById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Marketing content item not found." });

      const updates: Record<string, any> = { updatedBy: String(req.user?.id || "admin") };
      if (req.body?.title !== undefined) updates.title = cleanStr(req.body.title, 140) || existing.title;
      if (VALID_FRANCHISES.has(req.body?.franchise)) updates.franchise = req.body.franchise;
      if (VALID_PILLARS.has(req.body?.pillar)) updates.pillar = req.body.pillar;
      if (VALID_OBJECTIVES.has(req.body?.objective)) updates.objective = req.body.objective;
      if (req.body?.audience !== undefined) updates.audience = cleanStr(req.body.audience, 220);
      if (req.body?.mainMessage !== undefined) updates.mainMessage = cleanMultiline(req.body.mainMessage, 600);
      if (req.body?.hook !== undefined) updates.hook = cleanStr(req.body.hook, 220);
      if (req.body?.headline !== undefined) updates.headline = cleanStr(req.body.headline, 140);
      if (req.body?.supportingCopy !== undefined) updates.supportingCopy = cleanMultiline(req.body.supportingCopy, 360);
      if (req.body?.caption !== undefined) updates.caption = cleanMultiline(req.body.caption, 2200);
      if (req.body?.cta !== undefined) updates.cta = cleanStr(req.body.cta, 60);
      if (req.body?.suggestedDestination !== undefined) {
        updates.suggestedDestination = sanitizeDestination(req.body.suggestedDestination);
      }
      if (Array.isArray(req.body?.hashtags)) {
        updates.hashtags = req.body.hashtags
          .map((h: unknown) => cleanStr(h, 40).replace(/\s+/g, ""))
          .filter(Boolean)
          .map((h: string) => (h.startsWith("#") ? h : `#${h}`))
          .slice(0, 12);
      }
      if (req.body?.creativeConcept !== undefined) {
        updates.creativeConcept = cleanMultiline(req.body.creativeConcept, 500);
      }
      if (req.body?.imageDirection !== undefined) {
        updates.imageDirection = cleanMultiline(req.body.imageDirection, 400);
      }
      if (req.body?.typographyNotes !== undefined) {
        updates.typographyNotes = cleanStr(req.body.typographyNotes, 240);
      }
      if (VALID_FORMATS.has(req.body?.preferredFormat)) {
        updates.preferredFormat = req.body.preferredFormat;
        updates.platformAdaptations = buildStandardPlatformAdaptations(
          req.body.preferredFormat,
          cleanStr(req.body?.suggestedPublishTime || existing.suggestedPublishTime || "09:00 WAT", 24)
        );
      }
      if (req.body?.compositionSignature) {
        updates.compositionSignature = sanitizeSignature(
          req.body.compositionSignature,
          existing.compositionSignature
        );
      }
      if (req.body?.campaignId !== undefined) {
        updates.campaignId = req.body.campaignId ? cleanStr(req.body.campaignId, 64) : undefined;
      }
      if (req.body?.kitId !== undefined) {
        updates.kitId = req.body.kitId ? cleanStr(req.body.kitId, 64) : undefined;
      }
      if (req.body?.plannedDate !== undefined) {
        if (req.body.plannedDate === "" || req.body.plannedDate === null) {
          updates.plannedDate = undefined;
        } else if (SAFE_DATE_RE.test(String(req.body.plannedDate))) {
          updates.plannedDate = String(req.body.plannedDate);
        } else {
          return res.status(400).json({ error: "plannedDate must use YYYY-MM-DD format." });
        }
      }
      if (req.body?.suggestedPublishTime !== undefined) {
        updates.suggestedPublishTime = cleanStr(req.body.suggestedPublishTime, 24);
      }
      if (Array.isArray(req.body?.attachedAssets)) {
        updates.attachedAssets = sanitizeAssets(req.body.attachedAssets);
      }
      if (req.body?.accentOverride !== undefined) {
        updates.accentOverride =
          req.body.accentOverride && SAFE_HEX_RE.test(String(req.body.accentOverride))
            ? String(req.body.accentOverride).toUpperCase()
            : undefined;
      }
      if (VALID_THEMES.has(req.body?.themeOverride)) {
        updates.themeOverride = req.body.themeOverride;
      }

      const movedDate = updates.plannedDate !== undefined && updates.plannedDate !== existing.plannedDate;
      updates.auditHistory = [
        ...(existing.auditHistory || []).slice(-39),
        makeAudit(req, movedDate ? "rescheduled" : "updated", {
          note: movedDate ? `Moved date to ${updates.plannedDate || "unscheduled"}` : undefined,
        }),
      ];

      const updated = db.updateMarketingContentItem(req.params.id, updates);
      await db.flushPersistence();
      const similarityWarnings = updated
        ? analyzeCompositionSimilarity(updated.compositionSignature, db.getMarketingContentItems(), updated.id)
        : [];
      res.json({ success: true, item: updated, similarityWarnings });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to update content item" });
    }
  });

  apiRouter.post("/admin/marketing/items/:id/status", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const existing = db.getMarketingContentItemById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Marketing content item not found." });
      const nextStatus = String(req.body?.status || "");
      if (!VALID_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: "Invalid marketing content status." });
      }
      if (nextStatus === "scheduled" && !existing.plannedDate && !SAFE_DATE_RE.test(String(req.body?.plannedDate || ""))) {
        return res.status(400).json({
          error: "Assign a planned date before marking an item scheduled internally.",
        });
      }
      const updates: Record<string, any> = {
        status: nextStatus as MarketingContentStatus,
        updatedBy: String(req.user?.id || "admin"),
      };
      if (SAFE_DATE_RE.test(String(req.body?.plannedDate || ""))) {
        updates.plannedDate = String(req.body.plannedDate);
      }
      if (req.body?.note !== undefined) {
        updates.approvalNote = cleanStr(req.body.note, 300);
      }
      if (nextStatus === "approved") {
        updates.approvedBy = String(req.user?.fullName || req.user?.email || "Admin");
        updates.approvedAt = new Date().toISOString();
      }
      updates.auditHistory = [
        ...(existing.auditHistory || []).slice(-39),
        makeAudit(req, `status_${nextStatus}`, {
          fromStatus: existing.status,
          toStatus: nextStatus as MarketingContentStatus,
          note: req.body?.note,
        }),
      ];
      const updated = db.updateMarketingContentItem(req.params.id, updates);
      await db.flushPersistence();
      res.json({ success: true, item: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to update content status" });
    }
  });

  apiRouter.post("/admin/marketing/items/:id/duplicate", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const src = db.getMarketingContentItemById(req.params.id);
    if (!src) return res.status(404).json({ error: "Marketing content item not found." });
    const copy = db.createMarketingContentItem({
      ...src,
      starterKey: undefined,
      title: `${src.title} (Copy)`,
      status: "draft",
      plannedDate: undefined,
      approvedBy: undefined,
      approvedAt: undefined,
      isStarterSeed: false,
      auditHistory: [
        makeAudit(req, "duplicated", {
          note: `Duplicated from ${src.title}`,
          toStatus: "draft",
        }),
      ],
      createdBy: String(req.user?.id || "admin"),
    });
    await db.flushPersistence();
    res.status(201).json({ success: true, item: copy });
  });

  apiRouter.delete("/admin/marketing/items/:id", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const ok = db.deleteMarketingContentItem(req.params.id);
    if (!ok) return res.status(404).json({ error: "Marketing content item not found." });
    await db.flushPersistence();
    res.json({ success: true });
  });

  // =========================================================================
  // ANTI-REPETITION SIMILARITY CHECK
  // =========================================================================

  apiRouter.post("/admin/marketing/similarity-check", requireAuth, requireAdmin(), (req, res) => {
    const signature = sanitizeSignature(req.body?.compositionSignature);
    const excludeItemId = req.body?.excludeItemId ? String(req.body.excludeItemId) : undefined;
    const warnings = analyzeCompositionSimilarity(
      signature,
      db.getMarketingContentItems(),
      excludeItemId
    );
    res.json({ success: true, warnings });
  });

  // =========================================================================
  // AUTO-PREPARE COPY (GEMINI AI + INSTANT DEMO FALLBACK)
  // =========================================================================

  apiRouter.post("/admin/marketing/items/:id/auto-prepare", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    try {
      const existing = db.getMarketingContentItemById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Marketing content item not found." });

      const variantIndex = Number(req.body?.variantIndex || (existing.auditHistory || []).length || 0);
      let source: "ai" | "openai" | "demo_fallback" = "demo_fallback";
      let prepared = buildAutoPreparedCopyFallback(existing, variantIndex);

      if (isGeminiConfigured()) {
        try {
          const prompt = [
            "You are the editorial copywriter for KeedoHub (an Artist Career Operating Platform).",
            "Rewrite this single social media post so it is sharp, confident, concise, and human — zero hype, zero fake metrics, zero emoji spam.",
            `Title: ${existing.title}`,
            `Franchise: ${existing.franchise}`,
            `Pillar: ${existing.pillar}`,
            `Core Message: ${existing.mainMessage || existing.supportingCopy}`,
            `Audience: ${existing.audience || "Independent and emerging music artists"}`,
            `Return strict JSON ONLY with keys: headline (max 56 chars), hook (max 70 chars), supportingCopy (max 130 chars), caption (2-3 short paragraphs, max 520 chars), cta (max 28 chars), hashtags (array of 4-6 tags starting with #).`,
          ].join("\n");

          const result = await generateGeminiContent({
            taskId: "marketing_post_rewrite",
            contents: prompt,
            config: { responseMimeType: "application/json" },
          });
          const rawText = String(result?.text || "").trim();
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed && typeof parsed.headline === "string" && typeof parsed.caption === "string") {
              prepared = {
                headline: cleanStr(parsed.headline, 64) || prepared.headline,
                hook: cleanStr(parsed.hook, 84) || prepared.hook,
                supportingCopy: cleanStr(parsed.supportingCopy, 150) || prepared.supportingCopy,
                caption: cleanMultiline(parsed.caption, 800) || prepared.caption,
                cta: cleanStr(parsed.cta, 32) || prepared.cta,
                hashtags: Array.isArray(parsed.hashtags)
                  ? parsed.hashtags
                      .map((h: any) => cleanStr(h, 36))
                      .filter(Boolean)
                      .map((h: string) => (h.startsWith("#") ? h : `#${h}`))
                      .slice(0, 6)
                  : prepared.hashtags,
              };
              source = result._aiMeta?.provider === "openai" ? "openai" : "ai";
            }
          }
        } catch {
          // Graceful deterministic fallback for demo/offline resilience
          source = "demo_fallback";
        }
      }

      const updated = db.updateMarketingContentItem(req.params.id, {
        headline: prepared.headline,
        hook: prepared.hook,
        supportingCopy: prepared.supportingCopy,
        caption: prepared.caption,
        cta: prepared.cta,
        hashtags: prepared.hashtags,
        preferredFormat: DEFAULT_MARKETING_FORMAT,
        updatedBy: String(req.user?.id || "admin"),
        auditHistory: [
          ...(existing.auditHistory || []).slice(-39),
          makeAudit(req, "auto_prepare_copy", {
            note: source === "ai" ? "Auto-prepared via Gemini AI" : "Auto-prepared via demo preset fallback",
          }),
        ],
      });
      await db.flushPersistence();
      return res.json({ success: true, item: updated, source });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to auto-prepare post copy" });
    }
  });

  // =========================================================================
  // REAL IMAGEMAGICK RENDERING & CONTACT SHEET
  // =========================================================================

  apiRouter.get("/admin/marketing/items/:id/render", requireAuth, requireAdmin(), async (req, res) => {
    try {
      const item = db.getMarketingContentItemById(req.params.id);
      if (!item) return res.status(404).json({ error: "Marketing content item not found." });
      const reqFmt = String(req.query.format || DEFAULT_MARKETING_FORMAT);
      const format: MarketingPlatformFormat = VALID_FORMATS.has(reqFmt)
        ? (reqFmt as MarketingPlatformFormat)
        : DEFAULT_MARKETING_FORMAT;
      const showSafeZones = req.query.safeZones === "1" || req.query.safeZones === "true";
      const download = req.query.download === "1" || req.query.download === "true";

      const rendered = await renderMarketingItemPng({ item, format, showSafeZones });
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=30");
      if (download) {
        const fname = `${slugify(item.title)}_${format}.png`;
        res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
      }
      return res.send(rendered.buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to render marketing artwork PNG" });
    }
  });

  apiRouter.get("/admin/marketing/contact-sheet", requireAuth, requireAdmin(), async (req, res) => {
    try {
      const items = db.getMarketingContentItems().filter((i) => i.status !== "archived");
      const target = items.filter((i) => i.isStarterSeed);
      const chosen = target.length >= 4 ? target : items;
      if (chosen.length === 0) {
        return res.status(404).json({ error: "No marketing items available to render contact sheet." });
      }
      const sheet = await renderMarketingContactSheetPng(chosen.slice(0, 30), { cols: 5, cellWidth: 280 });
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (req.query.download === "1") {
        res.setHeader("Content-Disposition", `attachment; filename="kh_marketing_contact_sheet.png"`);
      }
      return res.send(sheet.buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to render contact sheet" });
    }
  });

  // =========================================================================
  // EXISTING APPROVED ASSETS (NO DISCONNECTED ASSET VAULT!)
  // =========================================================================

  apiRouter.get("/admin/marketing/approved-assets", requireAuth, requireAdmin(), (_req, res) => {
    const assets: Array<{ id: string; source: "brand_room" | "portfolio" | "cms_journal"; label: string; url: string; status: string }> = [];

    for (const a of (db as any).getBrandRoomAssets?.() || []) {
      const img = a?.backgroundImageUrl;
      if (a && (a.status === "approved" || a.status === "published") && img && isSafeAssetUrl(img)) {
        assets.push({
          id: a.id,
          source: "brand_room",
          label: cleanStr(a.title || a.headline || "Brand Room Asset", 100),
          url: img,
          status: a.status,
        });
      }
    }
    for (const p of (db as any).getPortfolioCaseStudies?.() || []) {
      const img = p?.imageUrl;
      if (p && p.status === "published" && img && isSafeAssetUrl(img)) {
        assets.push({
          id: p.id,
          source: "portfolio",
          label: cleanStr(p.title || "Portfolio Visual", 100),
          url: img,
          status: "published",
        });
      }
    }
    for (const post of (db as any).getCmsBlogPosts?.() || []) {
      if (post && post.status === "published" && post.coverImageUrl && isSafeAssetUrl(post.coverImageUrl)) {
        assets.push({
          id: post.id,
          source: "cms_journal",
          label: cleanStr(post.title || "Journal Cover", 100),
          url: post.coverImageUrl,
          status: "published",
        });
      }
    }

    res.json({ success: true, assets: assets.slice(0, 60) });
  });

  // =========================================================================
  // SEED RESTORE (NON-DESTRUCTIVE, IDEMPOTENT)
  // =========================================================================

  apiRouter.post("/admin/marketing/seed-starter", requireAuth, requireAdmin(), async (req: any, res) => {
    if (!requireMutationAdmin(req, res)) return;
    const starter = buildStarterMarketingProgramme(String(req.user?.id || "admin"));
    const result = db.seedMissingStarterMarketingData(starter);
    await db.flushPersistence();
    res.json({ success: true, ...result });
  });

  // =========================================================================
  // EXISTING SEO SYSTEM SUMMARY (REUSED — NO DUPLICATION)
  // =========================================================================

  apiRouter.get("/admin/marketing/seo-summary", requireAuth, requireAdmin(), (_req, res) => {
    try {
      const audit = runSeoAudit();
      res.json({
        success: true,
        audit,
        roadmap: KH_MARKETING_ROADMAP_POSTURE.phase3SearchAndGrowth,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to load SEO summary" });
    }
  });

  // Register complete KH Marketing OS upgrade routes (brand governance, templates,
  // campaign planner, AI team, QC, AI visuals, carousels, motion MP4, publishing desk, GSC, analytics)
  registerKhMarketingOSRoutes(apiRouter, {
    requireAuth,
    requireAdmin,
    isFullSystemAdmin,
  });
}
