import type { Response, Router } from "express";
import { db } from "../db";
import { isFullSystemAdmin } from "../security/guards";
import {
  DECISION_STATUS_LABELS,
  EVIDENCE_TYPE_LABELS,
  PRODUCT_INTELLIGENCE_DOMAINS,
  VALID_DECISION_STATUSES,
  VALID_EVIDENCE_TYPES,
  VALID_PRODUCT_DOMAINS,
  VALID_ROADMAP_HORIZONS,
  VALID_ROADMAP_STATUSES,
  buildProductIntelligenceSummary,
  computeOpportunityWeightedScore,
  getResearchLinksSnapshot,
  groupRoadmapByHorizon,
  normalizeOpportunityScoring,
  sanitizeResearchSources,
  sortOpportunitiesByScore,
  synthesizeOpportunityDraftWithAi,
} from "../domain/productIntelligenceEngine";
import type {
  OpportunityDecisionStatus,
  ProductIntelligenceDomain,
  ResearchEvidenceType,
  RoadmapHorizon,
  RoadmapItemStatus,
} from "../../src/types";

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw || "").trim().slice(0, maxLen);
}

function cleanStringList(raw: unknown, maxItems = 12, maxLen = 120): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((x) => cleanText(x, maxLen))
        .filter(Boolean)
    )
  ).slice(0, maxItems);
}

export interface ProductIntelligenceRouteDeps {
  requireAuth: any;
  requireAdmin: any;
  aiRateLimit?: any;
}

/**
 * Internal Admin-Only Product Intelligence routes.
 * Ordinary artists and support staff are strictly denied access so confidential
 * strategic research, opportunity scores, and internal roadmap decisions stay private.
 */
export function registerProductIntelligenceRoutes(
  apiRouter: Router,
  deps: ProductIntelligenceRouteDeps
): void {
  const { requireAuth, requireAdmin, aiRateLimit } = deps;

  const ensureFullAdmin = (req: any, res: Response): boolean => {
    if (!isFullSystemAdmin(req.user?.systemRole)) {
      res.status(403).json({
        error: "Full administrator access is required for Product Intelligence.",
        code: "FULL_ADMIN_REQUIRED",
      });
      return false;
    }
    return true;
  };

  // Summary & overview
  apiRouter.get(
    "/admin/product-intelligence/summary",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      res.json({
        success: true,
        summary: buildProductIntelligenceSummary(),
        domains: PRODUCT_INTELLIGENCE_DOMAINS,
        evidenceTypeLabels: EVIDENCE_TYPE_LABELS,
        decisionStatusLabels: DECISION_STATUS_LABELS,
      });
    }
  );

  // Research records list
  apiRouter.get(
    "/admin/product-intelligence/research",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const domain = cleanText(req.query?.domain, 80);
      const evidenceType = cleanText(req.query?.evidenceType, 60);
      let records = db.getProductResearchRecords();
      if (domain) records = records.filter((r) => r.domain === domain);
      if (evidenceType) records = records.filter((r) => r.evidenceType === evidenceType);
      res.json({ success: true, records });
    }
  );

  // Create traceable research record
  apiRouter.post(
    "/admin/product-intelligence/research",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const domain = cleanText(req.body?.domain, 80) as ProductIntelligenceDomain;
      if (!VALID_PRODUCT_DOMAINS.has(domain)) {
        return res.status(400).json({ error: "Select a valid product intelligence domain." });
      }
      const title = cleanText(req.body?.title, 200);
      const summary = cleanText(req.body?.summary, 4000);
      if (title.length < 3 || summary.length < 10) {
        return res.status(400).json({ error: "Research title and summary are required." });
      }
      const evidenceType = cleanText(req.body?.evidenceType || "observed_pattern", 60) as ResearchEvidenceType;
      if (!VALID_EVIDENCE_TYPES.has(evidenceType)) {
        return res.status(400).json({ error: "Select a valid evidence classification." });
      }
      const sources = sanitizeResearchSources(req.body?.sources);
      if (evidenceType === "verified_research" && sources.length === 0) {
        return res.status(400).json({
          error: "Verified research requires at least one traceable source citation.",
          code: "SOURCE_CITATION_REQUIRED",
        });
      }
      const aiAssisted = req.body?.aiAssisted === true || evidenceType === "ai_suggestion";
      const record = db.createProductResearchRecord({
        domain,
        title,
        summary,
        evidenceType,
        sources,
        regionFocus: cleanText(req.body?.regionFocus, 120) || undefined,
        artistSegment: cleanText(req.body?.artistSegment, 120) || undefined,
        tags: cleanStringList(req.body?.tags),
        aiAssisted,
        aiModelUsed: aiAssisted ? cleanText(req.body?.aiModelUsed, 80) || undefined : undefined,
        externalResearchStatus: sources.length > 0 ? "human_cited" : aiAssisted ? "ai_synthesis_only" : "live_search_unavailable",
        createdByUserId: req.user.id,
        createdByName: req.user.name || req.user.email || "Admin",
        ...(evidenceType === "verified_research"
          ? { verifiedByUserId: req.user.id, verifiedAt: new Date().toISOString() }
          : {}),
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: req.user.name || req.user.email || "Admin",
        adminRole: req.user.systemRole || "admin",
        action: "product_intelligence_research_created",
        targetType: "product_research",
        targetId: record.id,
        details: { domain: record.domain, evidenceType: record.evidenceType, sourcesCount: record.sources.length },
        result: "success",
      });

      await db.flushPersistence();
      res.status(201).json({ success: true, record });
    }
  );

  // Verify or update research record
  apiRouter.patch(
    "/admin/product-intelligence/research/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const existing = db.getProductResearchRecordById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Research record not found." });

      const nextEvidenceType = (
        req.body?.evidenceType ? cleanText(req.body.evidenceType, 60) : existing.evidenceType
      ) as ResearchEvidenceType;
      if (!VALID_EVIDENCE_TYPES.has(nextEvidenceType)) {
        return res.status(400).json({ error: "Invalid evidence classification." });
      }
      const nextSources =
        req.body?.sources !== undefined ? sanitizeResearchSources(req.body.sources) : existing.sources;

      if (nextEvidenceType === "verified_research" && nextSources.length === 0) {
        return res.status(400).json({
          error: "Verified research requires at least one traceable source citation.",
          code: "SOURCE_CITATION_REQUIRED",
        });
      }

      const updated = db.updateProductResearchRecord(existing.id, {
        title: req.body?.title !== undefined ? cleanText(req.body.title, 200) || existing.title : existing.title,
        summary: req.body?.summary !== undefined ? cleanText(req.body.summary, 4000) || existing.summary : existing.summary,
        evidenceType: nextEvidenceType,
        sources: nextSources,
        tags: req.body?.tags !== undefined ? cleanStringList(req.body.tags) : existing.tags,
        regionFocus: req.body?.regionFocus !== undefined ? cleanText(req.body.regionFocus, 120) || undefined : existing.regionFocus,
        artistSegment: req.body?.artistSegment !== undefined ? cleanText(req.body.artistSegment, 120) || undefined : existing.artistSegment,
        externalResearchStatus: nextSources.length > 0 ? "human_cited" : existing.externalResearchStatus,
        ...(nextEvidenceType === "verified_research" && !existing.verifiedAt
          ? { verifiedByUserId: req.user.id, verifiedAt: new Date().toISOString() }
          : {}),
      });

      await db.flushPersistence();
      res.json({ success: true, record: updated });
    }
  );

  // List ranked opportunities
  apiRouter.get(
    "/admin/product-intelligence/opportunities",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const domain = cleanText(req.query?.domain, 80);
      const decisionStatus = cleanText(req.query?.decisionStatus, 60);
      let opportunities = sortOpportunitiesByScore(db.getProductOpportunities());
      if (domain) opportunities = opportunities.filter((o) => o.domain === domain);
      if (decisionStatus) opportunities = opportunities.filter((o) => o.decisionStatus === decisionStatus);
      res.json({ success: true, opportunities });
    }
  );

  // Optional AI synthesis of an opportunity draft (honest unconfigured fallback)
  apiRouter.post(
    "/admin/product-intelligence/opportunities/synthesize",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    ...(aiRateLimit ? [aiRateLimit] : []),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const domain = cleanText(req.body?.domain, 80) as ProductIntelligenceDomain;
      if (!VALID_PRODUCT_DOMAINS.has(domain)) {
        return res.status(400).json({ error: "Select a valid product domain." });
      }
      const question = cleanText(req.body?.question, 1500);
      if (question.length < 8) {
        return res.status(400).json({ error: "Enter a strategic question or opportunity hypothesis (min 8 chars)." });
      }
      const linkedResearch = getResearchLinksSnapshot(
        Array.isArray(req.body?.linkedResearchIds) ? req.body.linkedResearchIds : []
      );
      const synthesis = await synthesizeOpportunityDraftWithAi({
        domain,
        question,
        linkedResearch,
      });

      if (!synthesis.ok) {
        return res.status(synthesis.status).json({
          success: false,
          configured: synthesis.configured,
          code: synthesis.code,
          error: synthesis.error,
          attempts: synthesis.attempts,
        });
      }

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: req.user.name || req.user.email || "Admin",
        adminRole: req.user.systemRole || "admin",
        action: "product_intelligence_ai_synthesis",
        targetType: "product_intelligence",
        targetId: domain,
        details: {
          model: synthesis.model,
          estimatedCostUsd: synthesis.estimatedCostUsd,
          linkedResearchCount: linkedResearch.length,
        },
        result: "success",
      });

      res.json({
        success: true,
        ...synthesis,
      });
    }
  );

  // Create opportunity assessment
  apiRouter.post(
    "/admin/product-intelligence/opportunities",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const domain = cleanText(req.body?.domain, 80) as ProductIntelligenceDomain;
      if (!VALID_PRODUCT_DOMAINS.has(domain)) {
        return res.status(400).json({ error: "Select a valid domain." });
      }
      const title = cleanText(req.body?.title, 200);
      const problemStatement = cleanText(req.body?.problemStatement, 2000);
      if (title.length < 3 || problemStatement.length < 8) {
        return res.status(400).json({ error: "Opportunity title and problem statement are required." });
      }

      const linkedResearchIds = cleanStringList(req.body?.linkedResearchIds, 20, 80);
      const linkedResearch = getResearchLinksSnapshot(linkedResearchIds);
      const evidenceType = cleanText(req.body?.evidenceType || "hypothesis", 60) as ResearchEvidenceType;
      if (!VALID_EVIDENCE_TYPES.has(evidenceType)) {
        return res.status(400).json({ error: "Invalid evidence type." });
      }
      if (evidenceType === "verified_research" && linkedResearch.length === 0) {
        return res.status(400).json({
          error: "Link at least one cited research record before marking an opportunity as verified research.",
          code: "SOURCE_CITATION_REQUIRED",
        });
      }

      const scoring = normalizeOpportunityScoring(req.body?.scoring);
      const { weightedScore, rankingReasoning } = computeOpportunityWeightedScore(scoring);
      const rawDemand = cleanText(req.body?.potentialDemand || "unknown", 20);
      const potentialDemand: "low" | "medium" | "high" | "unknown" =
        rawDemand === "low" || rawDemand === "medium" || rawDemand === "high" ? rawDemand : "unknown";

      // New opportunities start under consideration or research_required — never auto-approved
      const initialStatus: OpportunityDecisionStatus =
        req.body?.decisionStatus === "research_required"
          ? "research_required"
          : req.body?.decisionStatus === "existing_feature_improvement"
          ? "existing_feature_improvement"
          : "under_consideration";

      const now = new Date().toISOString();
      const opportunity = db.createProductOpportunity({
        title,
        domain,
        problemStatement,
        targetAudience: cleanText(req.body?.targetAudience, 500) || "Independent and emerging artists",
        existingSolutions: cleanText(req.body?.existingSolutions, 1500),
        limitationsOfExisting: cleanText(req.body?.limitationsOfExisting, 1500),
        evidenceSummary: cleanText(req.body?.evidenceSummary, 2000),
        evidenceType,
        linkedResearchIds: linkedResearch.map((r) => r.id),
        potentialDemand,
        proposedSolution: cleanText(req.body?.proposedSolution, 2000),
        existingFeatureTarget: cleanText(req.body?.existingFeatureTarget, 200) || undefined,
        prefersExistingImprovement: req.body?.prefersExistingImprovement !== false,
        technicalImplications: cleanText(req.body?.technicalImplications, 1500),
        financialImplications: cleanText(req.body?.financialImplications, 1500),
        scoring,
        weightedScore,
        rankingReasoning,
        decisionStatus: initialStatus,
        decisionHistory: [
          {
            status: initialStatus,
            actorUserId: req.user.id,
            actorName: req.user.name || req.user.email || "Admin",
            reason: "Opportunity created for evaluation.",
            at: now,
          },
        ],
        aiGenerated: req.body?.aiGenerated === true || evidenceType === "ai_suggestion",
        aiModelUsed: cleanText(req.body?.aiModelUsed, 80) || undefined,
        createdByUserId: req.user.id,
        createdByName: req.user.name || req.user.email || "Admin",
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: req.user.name || req.user.email || "Admin",
        adminRole: req.user.systemRole || "admin",
        action: "product_intelligence_opportunity_created",
        targetType: "product_opportunity",
        targetId: opportunity.id,
        details: { domain: opportunity.domain, weightedScore: opportunity.weightedScore, decisionStatus: initialStatus },
        result: "success",
      });

      await db.flushPersistence();
      res.status(201).json({ success: true, opportunity });
    }
  );

  // Update opportunity decision (explicit human approval / rejection / deferral)
  apiRouter.patch(
    "/admin/product-intelligence/opportunities/:id/decision",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const existing = db.getProductOpportunityById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Opportunity not found." });

      const nextStatus = cleanText(req.body?.decisionStatus, 60) as OpportunityDecisionStatus;
      if (!VALID_DECISION_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: "Unsupported decision status." });
      }
      const reason = cleanText(req.body?.reason, 1000);
      if ((nextStatus === "rejected" || nextStatus === "deferred") && reason.length < 5) {
        return res.status(400).json({
          error: "Provide a brief reason when rejecting or deferring an opportunity.",
        });
      }

      const scoring = req.body?.scoring ? normalizeOpportunityScoring(req.body.scoring) : existing.scoring;
      const { weightedScore, rankingReasoning } = computeOpportunityWeightedScore(scoring);
      const now = new Date().toISOString();
      const actorName = req.user.name || req.user.email || "Admin";

      const updated = db.updateProductOpportunity(existing.id, {
        scoring,
        weightedScore,
        rankingReasoning,
        decisionStatus: nextStatus,
        decisionReason: reason || existing.decisionReason,
        ...(nextStatus === "approved"
          ? {
              approvedByUserId: req.user.id,
              approvedByName: actorName,
              approvedAt: now,
            }
          : {}),
        decisionHistory: [
          ...existing.decisionHistory,
          {
            status: nextStatus,
            actorUserId: req.user.id,
            actorName,
            reason: reason || undefined,
            at: now,
          },
        ].slice(-40),
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: req.user.name || req.user.email || "Admin",
        adminRole: req.user.systemRole || "admin",
        action: `product_intelligence_decision_${nextStatus}`,
        targetType: "product_opportunity",
        targetId: existing.id,
        details: { previousStatus: existing.decisionStatus, nextStatus, reason: reason || undefined },
        result: "success",
      });

      await db.flushPersistence();
      res.json({ success: true, opportunity: updated });
    }
  );

  // Rolling 1-3 year Strategic Roadmap
  apiRouter.get(
    "/admin/product-intelligence/roadmap",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const items = db.getProductRoadmapItems();
      res.json({
        success: true,
        items,
        byHorizon: groupRoadmapByHorizon(items),
      });
    }
  );

  // Promote an APPROVED opportunity (or explicitly approved improvement) to the roadmap
  apiRouter.post(
    "/admin/product-intelligence/roadmap",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const horizon = cleanText(req.body?.horizon, 40) as RoadmapHorizon;
      if (!VALID_ROADMAP_HORIZONS.has(horizon)) {
        return res.status(400).json({ error: "Select a roadmap horizon: immediate, medium_term, or long_term." });
      }
      const linkedOpportunityId = cleanText(req.body?.linkedOpportunityId, 80) || undefined;
      if (linkedOpportunityId) {
        const opp = db.getProductOpportunityById(linkedOpportunityId);
        if (!opp) {
          return res.status(404).json({ error: "Linked opportunity not found." });
        }
        if (opp.decisionStatus !== "approved" && opp.decisionStatus !== "existing_feature_improvement") {
          return res.status(400).json({
            error: "Authorised human approval is required before promoting an opportunity to the strategic roadmap.",
            code: "OPPORTUNITY_APPROVAL_REQUIRED",
          });
        }
      }

      const title = cleanText(req.body?.title, 200);
      const description = cleanText(req.body?.description, 2500);
      if (title.length < 3 || description.length < 8) {
        return res.status(400).json({ error: "Roadmap item title and description are required." });
      }

      const now = new Date().toISOString();
      const actorName = req.user.name || req.user.email || "Admin";
      const item = db.createProductRoadmapItem({
        title,
        description,
        horizon,
        status: "planned",
        linkedOpportunityId,
        existingAreaTargeted: cleanText(req.body?.existingAreaTargeted, 200) || undefined,
        prefersExistingImprovement: req.body?.prefersExistingImprovement !== false,
        dependencies: cleanStringList(req.body?.dependencies),
        resourceRequirements: cleanText(req.body?.resourceRequirements, 1000) || "To be scoped by engineering & creative leadership.",
        risks: cleanStringList(req.body?.risks),
        ownerUserId: req.user.id,
        ownerName: actorName,
        targetQuarter: cleanText(req.body?.targetQuarter, 30) || undefined,
        approvedByUserId: req.user.id,
        approvedByName: actorName,
        approvedAt: now,
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: req.user.name || req.user.email || "Admin",
        adminRole: req.user.systemRole || "admin",
        action: "product_intelligence_roadmap_created",
        targetType: "product_roadmap_item",
        targetId: item.id,
        details: { horizon: item.horizon, linkedOpportunityId },
        result: "success",
      });

      await db.flushPersistence();
      res.status(201).json({ success: true, item });
    }
  );

  // Update roadmap item status
  apiRouter.patch(
    "/admin/product-intelligence/roadmap/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const existing = db.getProductRoadmapItemById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Roadmap item not found." });

      const nextStatus = (
        req.body?.status ? cleanText(req.body.status, 40) : existing.status
      ) as RoadmapItemStatus;
      if (!VALID_ROADMAP_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: "Invalid roadmap status." });
      }
      const nextHorizon = (
        req.body?.horizon ? cleanText(req.body.horizon, 40) : existing.horizon
      ) as RoadmapHorizon;
      if (!VALID_ROADMAP_HORIZONS.has(nextHorizon)) {
        return res.status(400).json({ error: "Invalid roadmap horizon." });
      }

      const updated = db.updateProductRoadmapItem(existing.id, {
        status: nextStatus,
        horizon: nextHorizon,
        targetQuarter:
          req.body?.targetQuarter !== undefined
            ? cleanText(req.body.targetQuarter, 30) || undefined
            : existing.targetQuarter,
        resourceRequirements:
          req.body?.resourceRequirements !== undefined
            ? cleanText(req.body.resourceRequirements, 1000)
            : existing.resourceRequirements,
        dependencies:
          req.body?.dependencies !== undefined ? cleanStringList(req.body.dependencies) : existing.dependencies,
        risks: req.body?.risks !== undefined ? cleanStringList(req.body.risks) : existing.risks,
      });

      await db.flushPersistence();
      res.json({ success: true, item: updated });
    }
  );
}
