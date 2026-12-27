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
import { buildArtistGrowthIntelligence } from "../domain/artistGrowthIntelligence";
import { buildArtistCareerIntelligenceReport } from "../domain/artistCareerIntelligence";

interface GrowthRouteDeps {
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceAccess: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceIdentity: (expected: "artist" | "brand") => (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

export function registerGrowthEngineRoutes(apiRouter: Router, deps: GrowthRouteDeps) {
  const { requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity, canEditWorkspaceContent } = deps;

  apiRouter.get(
    "/workspaces/:workspaceId/growth/intelligence",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const intelligence = buildArtistGrowthIntelligence(db, req.params.workspaceId);
        if (!intelligence) {
          return res.status(404).json({ error: "Artist workspace intelligence unavailable" });
        }
        res.json({ success: true, intelligence });
      } catch (err: any) {
        console.error("GROWTH INTELLIGENCE ERROR:", err);
        res.status(500).json({ error: err?.message || "Failed to load growth intelligence" });
      }
    }
  );

  // Phase 3: Artist Career Intelligence (grounded position summary, inactive-area alerts & provenance tags)
  apiRouter.get(
    "/workspaces/:workspaceId/career-intelligence",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const useAi = String(req.query.useAi || "") === "true";
        const report = await buildArtistCareerIntelligenceReport(db, req.params.workspaceId, { useAi });
        if (!report) {
          return res.status(404).json({ error: "Artist career intelligence unavailable" });
        }
        return res.json({ success: true, report });
      } catch (err: any) {
        console.error("CAREER INTELLIGENCE ERROR:", err);
        return res.status(500).json({ error: err?.message || "Failed to load career intelligence" });
      }
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/career-intelligence",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Editor access required." });
      }
      try {
        const report = await buildArtistCareerIntelligenceReport(db, req.params.workspaceId, {
          useAi: Boolean(req.body?.useAi),
        });
        if (!report) {
          return res.status(404).json({ error: "Artist career intelligence unavailable" });
        }
        await db.flushPersistence();
        return res.json({ success: true, report });
      } catch (err: any) {
        console.error("CAREER INTELLIGENCE POST ERROR:", err);
        return res.status(500).json({ error: err?.message || "Failed to analyze career intelligence" });
      }
    }
  );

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
      if (!["active", "snoozed", "completed", "dismissed"].includes(status)) {
        return res.status(400).json({ error: "status must be active, snoozed, completed, or dismissed" });
      }
      const snoozedUntil =
        status === "snoozed" && typeof req.body?.snoozedUntil === "string"
          ? req.body.snoozedUntil.trim().slice(0, 40)
          : undefined;
      const state = db.upsertGrowthRecommendationState(
        req.params.workspaceId,
        req.params.recId,
        status,
        req.user?.id,
        { snoozedUntil }
      );
      res.json({ success: true, state });
    }
  );

  apiRouter.put(
    "/workspaces/:workspaceId/growth/next-actions/:actionId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, actionId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update next actions" });
      }
      if (!actionId || actionId.length > 140 || !/^[a-zA-Z0-9_-]+$/.test(actionId)) {
        return res.status(400).json({ error: "Invalid action identifier" });
      }

      // Validate that any entity-anchored actionId belongs to this workspace
      const releasePrefixes = [
        "na_release_missing_cover_",
        "na_release_missing_audio_",
        "na_release_no_content_",
        "na_release_outcome_review_",
        "na_release_link_goal_",
        "na_release_editorial_draft_",
      ];
      const milestonePrefixes = ["na_overdue_milestone_", "na_approaching_milestone_"];
      const staticIds = new Set([
        "na_pending_studio_review",
        "na_create_first_goal",
        "na_incomplete_artist_dna",
        "na_log_content_outcomes",
        "na_audience_capture",
      ]);

      let referencedMilestoneId: string | null = null;
      const matchedReleasePrefix = releasePrefixes.find((p) => actionId.startsWith(p));
      const matchedMilestonePrefix = milestonePrefixes.find((p) => actionId.startsWith(p));

      if (matchedReleasePrefix) {
        const releaseId = actionId.slice(matchedReleasePrefix.length);
        const rel = db.getReleases(workspaceId).find((r) => r.id === releaseId && !r.archived);
        if (!rel) {
          return res.status(404).json({ error: "Referenced release not found in this workspace" });
        }
      } else if (actionId.startsWith("na_opp_followup_")) {
        const oppId = actionId.slice("na_opp_followup_".length);
        const exists =
          db.getArtistOpportunityApplications(workspaceId).some((a) => a.opportunityId === oppId) ||
          db.getArtistOpportunities({ publishedOnly: true }).some((o) => o.id === oppId);
        if (!exists) {
          return res.status(404).json({ error: "Referenced opportunity not found" });
        }
      } else if (actionId.startsWith("na_goal_no_milestones_")) {
        const goalId = actionId.slice("na_goal_no_milestones_".length);
        const goal = db.getWorkspaceGoalById(workspaceId, goalId);
        if (!goal) {
          return res.status(404).json({ error: "Referenced career objective not found in this workspace" });
        }
      } else if (matchedMilestonePrefix) {
        referencedMilestoneId = actionId.slice(matchedMilestonePrefix.length);
        const ms = db.getMilestones(workspaceId).find((m) => m.id === referencedMilestoneId);
        if (!ms) {
          return res.status(404).json({ error: "Referenced milestone not found in this workspace" });
        }
      } else if (actionId.startsWith("na_clarify_brief_")) {
        const reqId = actionId.slice("na_clarify_brief_".length);
        const reqRec = db.getCreativeRequests(workspaceId).find((r) => r.id === reqId);
        if (!reqRec) {
          return res.status(404).json({ error: "Referenced creative request not found in this workspace" });
        }
      } else if (actionId.startsWith("na_overdue_content_")) {
        const contentId = actionId.slice("na_overdue_content_".length);
        const ci = db.getContentItems(workspaceId).find((c) => c.id === contentId);
        if (!ci) {
          return res.status(404).json({ error: "Referenced content item not found in this workspace" });
        }
      } else if (!staticIds.has(actionId)) {
        return res.status(404).json({ error: "Next action not found in this workspace" });
      }

      const rawAction = String(req.body?.action || "").trim().toLowerCase();
      const rawStatus = String(req.body?.status || "").trim().toLowerCase();
      let targetStatus: "active" | "snoozed" | "dismissed" | "completed" | null = null;

      if (rawAction === "reopen" || rawStatus === "active") targetStatus = "active";
      else if (rawAction === "snooze" || rawStatus === "snoozed") targetStatus = "snoozed";
      else if (rawAction === "dismiss" || rawStatus === "dismissed") targetStatus = "dismissed";
      else if (rawAction === "complete" || rawStatus === "completed") targetStatus = "completed";

      if (!targetStatus) {
        return res.status(400).json({ error: "Specify a valid action/status: reopen (active), snooze (snoozed), dismiss (dismissed), or complete (completed)" });
      }

      const currentIntel = buildArtistGrowthIntelligence(db, workspaceId);
      const allCurrent = currentIntel
        ? [
            ...currentIntel.nextActions,
            ...currentIntel.managedActions.snoozed,
            ...currentIntel.managedActions.dismissed,
            ...currentIntel.managedActions.completed,
          ]
        : [];
      const matchedAction = allCurrent.find((a) => a.id === actionId);

      let resolvedSnoozeUntil: string | undefined;
      if (targetStatus === "snoozed") {
        const preset = String(req.body?.snoozePreset || "").trim().toLowerCase();
        const todayUtc = new Date();
        const todayStr = todayUtc.toISOString().slice(0, 10);
        const addDaysIso = (days: number) => {
          const d = new Date(Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), todayUtc.getUTCDate() + days));
          return d.toISOString().slice(0, 10);
        };

        if (preset === "tomorrow") {
          resolvedSnoozeUntil = addDaysIso(1);
        } else if (preset === "one_week" || preset === "week") {
          resolvedSnoozeUntil = addDaysIso(7);
        } else {
          const rawUntil = String(req.body?.snoozedUntil || "").trim();
          if (!rawUntil) {
            return res.status(400).json({ error: "snoozedUntil date or snoozePreset ('tomorrow' | 'one_week') is required" });
          }
          if (!/^\d{4}-\d{2}-\d{2}$/.test(rawUntil)) {
            return res.status(400).json({ error: "snoozedUntil must be formatted as YYYY-MM-DD" });
          }
          const parsedMs = Date.parse(`${rawUntil}T00:00:00Z`);
          const maxMs = Date.parse(`${addDaysIso(365)}T00:00:00Z`);
          if (Number.isNaN(parsedMs) || rawUntil <= todayStr || parsedMs > maxMs) {
            return res.status(400).json({ error: "snoozedUntil must be a future date within the next 365 days" });
          }
          resolvedSnoozeUntil = rawUntil;
        }
      }

      if (targetStatus === "completed") {
        if (referencedMilestoneId) {
          const ms = db.getMilestones(workspaceId).find((m) => m.id === referencedMilestoneId);
          if (!ms) {
            return res.status(404).json({ error: "Referenced milestone not found" });
          }
          if (!ms.completed) {
            db.updateMilestone(ms.id, workspaceId, { completed: true, status: "achieved" });
          }
        } else if (matchedAction && !matchedAction.canComplete) {
          return res.status(409).json({
            error:
              matchedAction.completionNote ||
              "This action resolves automatically once the underlying workspace step is completed, or you can snooze or dismiss it.",
          });
        }
      }

      if (targetStatus === "active" && referencedMilestoneId) {
        const ms = db.getMilestones(workspaceId).find((m) => m.id === referencedMilestoneId);
        if (ms && ms.completed) {
          db.updateMilestone(ms.id, workspaceId, { completed: false, status: "pending" });
        }
      }

      const state = db.upsertGrowthRecommendationState(
        workspaceId,
        actionId,
        targetStatus,
        req.user?.id,
        {
          snoozedUntil: resolvedSnoozeUntil,
          conditionSignature: matchedAction?.conditionSignature,
        }
      );

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "UPDATE_NEXT_ACTION_STATE",
        "growth_action",
        actionId,
        `Updated next action '${actionId}' to ${targetStatus}`
      );

      const updatedIntelligence = buildArtistGrowthIntelligence(db, workspaceId);
      res.json({ success: true, state, intelligence: updatedIntelligence });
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

      let resolvedCareerGoalId: string | undefined = existingPlan.careerGoalId;
      if (b.careerGoalId !== undefined) {
        const rawGoalId = b.careerGoalId === null ? "" : String(b.careerGoalId).trim();
        if (!rawGoalId) {
          resolvedCareerGoalId = undefined;
        } else {
          const targetGoal = db.getWorkspaceGoalById(workspaceId, rawGoalId);
          if (!targetGoal) {
            return res.status(404).json({ error: "Career goal not found in this workspace" });
          }
          resolvedCareerGoalId = targetGoal.id;
        }
      }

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
        careerGoalId: resolvedCareerGoalId,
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
