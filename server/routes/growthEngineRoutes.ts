import crypto from "crypto";
import type { Router, Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "../routes";
import { db, type ContentItemRecord } from "../db";
import {
  buildArtistGrowthOverview,
  buildContentCsv,
  buildContentMarkdown,
  validateHttpUrl,
} from "../domain/artistGrowthEngine";

interface GrowthRouteDeps {
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceAccess: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceIdentity: (expected: "artist" | "brand") => (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

export function registerGrowthEngineRoutes(apiRouter: Router, deps: GrowthRouteDeps) {
  const { requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity, canEditWorkspaceContent } = deps;

  apiRouter.get(
    "/workspaces/:workspaceId/growth/overview",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const enhanceWithGemini = String(req.query.enhance || "") === "true";
        const overview = await buildArtistGrowthOverview(db, req.params.workspaceId, {
          enhanceWithGemini,
        });
        res.json({ success: true, overview });
      } catch (err: any) {
        console.error("GROWTH OVERVIEW ERROR:", err);
        res.status(500).json({ error: err?.message || "Failed to load growth overview" });
      }
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/growth/recommendations/:recId/status",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update recommendation state" });
      }
      const status = req.body?.status;
      if (!["active", "completed", "dismissed"].includes(status)) {
        return res.status(400).json({ error: "status must be active, completed, or dismissed" });
      }
      const state = db.upsertGrowthRecommendationState(
        req.params.workspaceId,
        req.params.recId,
        status,
        req.user?.id
      );
      res.json({ success: true, state });
    }
  );

  apiRouter.put(
    "/workspaces/:workspaceId/releases/:releaseId/growth-plan",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update release growth plan" });
      }
      const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
      if (!release) {
        return res.status(404).json({ error: "Release not found in this workspace" });
      }

      const b = req.body || {};
      const now = new Date().toISOString();
      const normalizeStringList = (val: unknown, max = 12): string[] =>
        Array.isArray(val)
          ? val
              .map((v) => String(v || "").trim())
              .filter(Boolean)
              .slice(0, max)
          : [];

      const safeInt = (val: unknown): number | undefined => {
        if (val === undefined || val === null || val === "") return undefined;
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) return undefined;
        return Math.round(num);
      };

      const existingPlan = release.growthPlan || {};
      const rawExperiments = Array.isArray(b.experiments) ? b.experiments : existingPlan.experiments;
      const normalizedExperiments = Array.isArray(rawExperiments)
        ? rawExperiments
            .filter((exp: any) => exp && String(exp.title || "").trim())
            .slice(0, 20)
            .map((exp: any) => ({
              id: String(exp.id || `exp_${crypto.randomUUID().slice(0, 8)}`),
              title: String(exp.title || "").trim().slice(0, 120),
              hypothesis: String(exp.hypothesis || "").trim().slice(0, 300),
              variantA: String(exp.variantA || "").trim().slice(0, 160),
              variantB: String(exp.variantB || "").trim().slice(0, 160),
              status: (["planned", "running", "completed"].includes(exp.status) ? exp.status : "planned") as
                | "planned"
                | "running"
                | "completed",
              winner: (["A", "B", "inconclusive"].includes(exp.winner) ? exp.winner : undefined) as
                | "A"
                | "B"
                | "inconclusive"
                | undefined,
              outcomeNote: exp.outcomeNote ? String(exp.outcomeNote).trim().slice(0, 300) : undefined,
              createdAt: String(exp.createdAt || now),
              updatedAt: now,
            }))
        : undefined;

      const reachInput = b.actualReachSummary && typeof b.actualReachSummary === "object" ? b.actualReachSummary : null;
      const actualReachSummary = reachInput
        ? {
            streamsEntered: safeInt(reachInput.streamsEntered),
            preSavesEntered: safeInt(reachInput.preSavesEntered),
            playlistAddsEntered: safeInt(reachInput.playlistAddsEntered),
            sharesEntered: safeInt(reachInput.sharesEntered),
            entrySource: "artist_entered" as const,
            updatedAt: now,
          }
        : existingPlan.actualReachSummary;

      const nextGrowthPlan = {
        targetAudiencePersona:
          b.targetAudiencePersona !== undefined
            ? String(b.targetAudiencePersona || "").trim().slice(0, 400)
            : existingPlan.targetAudiencePersona,
        primaryGoal:
          b.primaryGoal !== undefined
            ? String(b.primaryGoal || "").trim().slice(0, 300)
            : existingPlan.primaryGoal,
        campaignStartDate:
          b.campaignStartDate !== undefined
            ? String(b.campaignStartDate || "").trim().slice(0, 20)
            : existingPlan.campaignStartDate,
        campaignEndDate:
          b.campaignEndDate !== undefined
            ? String(b.campaignEndDate || "").trim().slice(0, 20)
            : existingPlan.campaignEndDate,
        keyThemes: b.keyThemes !== undefined ? normalizeStringList(b.keyThemes) : existingPlan.keyThemes,
        coreHooks: b.coreHooks !== undefined ? normalizeStringList(b.coreHooks) : existingPlan.coreHooks,
        channels: b.channels !== undefined ? normalizeStringList(b.channels) : existingPlan.channels,
        budgetNotes:
          b.budgetNotes !== undefined
            ? String(b.budgetNotes || "").trim().slice(0, 500)
            : existingPlan.budgetNotes,
        actualOutcomeNotes:
          b.actualOutcomeNotes !== undefined
            ? String(b.actualOutcomeNotes || "").trim().slice(0, 1000)
            : existingPlan.actualOutcomeNotes,
        actualReachSummary,
        experiments: normalizedExperiments,
        updatedAt: now,
      };

      const updated = db.updateRelease(releaseId, workspaceId, { growthPlan: nextGrowthPlan });
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "UPDATE_RELEASE_GROWTH_PLAN",
        "release",
        releaseId,
        `Updated Growth Plan for '${release.title}'`
      );
      res.json({ success: true, release: updated, growthPlan: updated.growthPlan });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/content-items/export",
    requireAuth,
    requireWorkspaceAccess,
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const format = String(req.query.format || "csv").toLowerCase();
      const releaseId = String(req.query.releaseId || "").trim();
      const items = db
        .getContentItems(workspaceId)
        .filter((i) => (!releaseId || releaseId === "all" ? true : i.releaseId === releaseId));
      const ws = db.getWorkspaceById(workspaceId);
      const dna = db.getArtistDNA(workspaceId);
      const artistName = dna?.artistName || ws?.name || "Artist";

      if (format === "markdown" || format === "md") {
        const md = buildContentMarkdown(items, artistName);
        res.setHeader("Content-Type", "text/markdown; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="keedohub-content-plan.md"`);
        return res.send(md);
      }

      const csv = buildContentCsv(items);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="keedohub-content-plan.csv"`);
      return res.send(csv);
    }
  );
}

export function sanitizeContentPerformancePayload(body: any): {
  ok: true;
  publicationUrl?: string;
  platformFormat?: string;
  publishedAt?: string;
  performanceLog?: ContentItemRecord["performanceLog"];
} | { ok: false; error: string } {
  const urlCheck = validateHttpUrl(body?.publicationUrl, "publicationUrl");
  if ("error" in urlCheck) return urlCheck;

  let performanceLog: ContentItemRecord["performanceLog"] | undefined;
  if (body?.performanceLog && typeof body.performanceLog === "object") {
    const raw = body.performanceLog;
    const nonNeg = (v: unknown): number | undefined => {
      if (v === undefined || v === null || v === "") return undefined;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
    };
    performanceLog = {
      views: nonNeg(raw.views),
      likes: nonNeg(raw.likes),
      saves: nonNeg(raw.saves),
      clicks: nonNeg(raw.clicks),
      shares: nonNeg(raw.shares),
      comments: nonNeg(raw.comments),
      notes: raw.notes ? String(raw.notes).trim().slice(0, 500) : undefined,
      entrySource: "artist_entered",
      loggedAt: new Date().toISOString(),
    };
  }

  return {
    ok: true,
    publicationUrl: urlCheck.value,
    platformFormat: body?.platformFormat ? String(body.platformFormat).trim().slice(0, 120) : undefined,
    publishedAt: body?.publishedAt ? String(body.publishedAt).trim().slice(0, 40) : undefined,
    performanceLog,
  };
}
