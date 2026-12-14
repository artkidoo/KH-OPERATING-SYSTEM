import type { Router, Request, Response, NextFunction } from "express";
import { db } from "../db";
import { notificationService } from "../notifications/notificationService";
import { emailDeliveryService } from "../notifications/emailDeliveryService";
import { evaluateRetentionNotificationEligibility } from "../domain/lifecycleIntelligence";
import { validateBoundedString } from "../security/guards";
import type { IdentityType, PendingPublicHandoff } from "../../src/types";

export interface LifecycleRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceAccess: (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (roles?: string[]) => (req: any, res: Response, next: NextFunction) => void;
}

export async function runLifecycleEvaluationSweep(options?: {
  triggerRetentionAlerts?: boolean;
  workspaceIds?: string[];
}): Promise<{
  evaluated: number;
  transitions: number;
  retentionTriggered: number;
  retentionSuppressed: number;
}> {
  const targetIds = new Set(options?.workspaceIds || []);
  const workspaces = db
    .getAllAdminWorkspaces()
    .filter((w) => w.status !== "suspended" && (targetIds.size === 0 || targetIds.has(w.id)));

  let evaluated = 0;
  let transitions = 0;
  let retentionTriggered = 0;
  let retentionSuppressed = 0;

  for (const ws of workspaces) {
    const before = db.getLifecycleState(ws.id)?.state;
    const summary = db.evaluateAndPersistWorkspaceLifecycle(ws.id, ws.ownerId);
    if (!summary) continue;
    evaluated += 1;
    if (before && before !== summary.lifecycle.state) {
      transitions += 1;
    }

    if (
      options?.triggerRetentionAlerts &&
      (summary.lifecycle.state === "dormant" || summary.lifecycle.state === "deliverable_available")
    ) {
      const owner = db.getUserById(ws.ownerId);
      const prefs = db.getWorkspaceNotificationPreferences(ws.id);
      const outbox = db.getNotificationOutbox(ws.id);
      const eligibility = evaluateRetentionNotificationEligibility({
        prefs,
        userEmail: owner?.email,
        outboxRecords: outbox,
      });

      if (!eligibility.allowedInApp && !eligibility.allowedEmail) {
        retentionSuppressed += 1;
        db.recordLifecycleEvent({
          userId: ws.ownerId,
          workspaceId: ws.id,
          identityType: ws.identityType,
          eventType: "retention.alert_suppressed",
          source: "lifecycle_sweep",
          idempotencyKey: `ret_sup:${ws.id}:${summary.lifecycle.state}:${new Date().toISOString().slice(0, 10)}`,
          payload: {
            state: summary.lifecycle.state,
            suppressionReason: eligibility.suppressionReason || "suppressed",
          },
        });
        continue;
      }

      const dayBucket = new Date().toISOString().slice(0, 10);
      const idempKey = `ret_nudge:${ws.id}:${summary.lifecycle.state}:${dayBucket}`;
      const isDormant = summary.lifecycle.state === "dormant";
      const title = isDormant
        ? `Pick up where you left off in ${ws.name}`
        : `Ready deliverables waiting in ${ws.name}`;
      const message = isDormant
        ? ws.identityType === "artist"
          ? "Your Artist OS release rollout and saved creative tools are waiting when you're ready for your next drop."
          : "Your Brand OS campaigns, studio templates, and saved briefs are ready for your next project."
        : "You have delivered studio assets or approved documents available in your workspace library.";

      const channels: Array<"in_app" | "email"> = [];
      if (eligibility.allowedInApp) channels.push("in_app");
      if (eligibility.allowedEmail) channels.push("email");

      if (channels.length > 0) {
        await notificationService.emit({
          workspaceId: ws.id,
          userId: ws.ownerId,
          eventType:
            summary.lifecycle.state === "dormant"
              ? "lifecycle.dormant"
              : "lifecycle.deliverable_available",
          title,
          message,
          category: isDormant ? "studio" : "documents",
          severity: "low",
          type: "info",
          entityType: "workspace",
          entityId: ws.id,
          actionTab: isDormant ? "home" : "library",
          actionLabel: isDormant ? "Open Workspace" : "View Library",
          idempotencyKey: idempKey,
          channels,
        });
        retentionTriggered += 1;
      }
    }
  }

  return { evaluated, transitions, retentionTriggered, retentionSuppressed };
}

export function registerLifecycleRoutes(apiRouter: Router, deps: LifecycleRouteDeps) {
  const { requireAuth, requireWorkspaceAccess, requireAdmin } = deps;

  // -------------------------------------------------------------------------
  // PROGRESSIVE ONBOARDING DRAFTS & SKIP
  // -------------------------------------------------------------------------
  apiRouter.get("/onboarding/draft", requireAuth, (req: any, res: Response) => {
    const workspaceId =
      typeof req.query.workspaceId === "string" && req.query.workspaceId.trim()
        ? req.query.workspaceId.trim()
        : undefined;
    if (workspaceId) {
      const userWorkspaces = db.getWorkspacesForUser(req.user.id);
      if (!userWorkspaces.some((w) => w.id === workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Workspace access required" });
      }
    }
    const draft = db.getOnboardingDraft(req.user.id, workspaceId);
    res.json({ success: true, draft });
  });

  apiRouter.put("/onboarding/draft", requireAuth, (req: any, res: Response) => {
    try {
      const { workspaceId, identityType, currentStep, fields, pendingHandoff } = req.body || {};
      const resolvedIdentity: IdentityType = identityType === "brand" ? "brand" : "artist";

      let cleanWorkspaceId: string | undefined;
      if (typeof workspaceId === "string" && workspaceId.trim()) {
        cleanWorkspaceId = workspaceId.trim();
        const userWorkspaces = db.getWorkspacesForUser(req.user.id);
        const ws = userWorkspaces.find((w) => w.id === cleanWorkspaceId);
        if (!ws) {
          return res.status(403).json({ error: "Forbidden: Workspace access required" });
        }
        if (ws.identityType !== resolvedIdentity) {
          return res.status(403).json({ error: "Forbidden: Cannot alter existing workspace identityType" });
        }
      }

      const safeFields: Record<string, any> = {};
      if (fields && typeof fields === "object") {
        const allowStringKeys = [
          "workspaceName",
          "genreOrNiche",
          "stage",
          "location",
          "primaryGoal",
          "targetAudience",
          "positioning",
          "releaseTitle",
          "releaseFormat",
          "releaseDate",
          "projectTitle",
          "projectDescription",
          "projectTargetDate",
          "mainOffer",
          "naturalLanguageInput",
          "idempotencyKey",
        ];
        for (const k of allowStringKeys) {
          if (typeof fields[k] === "string") {
            safeFields[k] = fields[k].slice(0, 2000);
          }
        }
        if (Array.isArray(fields.selectedPlatforms)) {
          safeFields.selectedPlatforms = fields.selectedPlatforms
            .slice(0, 20)
            .map((p: unknown) => String(p).slice(0, 60));
        }
        if (Array.isArray(fields.careerInterests)) {
          safeFields.careerInterests = fields.careerInterests
            .slice(0, 12)
            .map((c: unknown) => String(c).slice(0, 80));
        }
        if (typeof fields.enablePublicHub === "boolean") {
          safeFields.enablePublicHub = fields.enablePublicHub;
        }
      }

      const draft = db.saveOnboardingDraft({
        userId: req.user.id,
        workspaceId: cleanWorkspaceId,
        identityType: resolvedIdentity,
        currentStep: typeof currentStep === "number" ? currentStep : undefined,
        fields: safeFields,
        pendingHandoff:
          pendingHandoff && typeof pendingHandoff === "object"
            ? (pendingHandoff as PendingPublicHandoff)
            : undefined,
      });

      res.json({ success: true, draft });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to save onboarding draft" });
    }
  });

  apiRouter.post("/onboarding/skip", requireAuth, (req: any, res: Response) => {
    try {
      const { workspaceId, identityType, currentStep, fields } = req.body || {};
      const resolvedIdentity: IdentityType = identityType === "brand" ? "brand" : "artist";

      let cleanWorkspaceId: string | undefined;
      if (typeof workspaceId === "string" && workspaceId.trim()) {
        cleanWorkspaceId = workspaceId.trim();
        const userWorkspaces = db.getWorkspacesForUser(req.user.id);
        if (!userWorkspaces.some((w) => w.id === cleanWorkspaceId)) {
          return res.status(403).json({ error: "Forbidden: Workspace access required" });
        }
      }

      const draft = db.skipOnboarding({
        userId: req.user.id,
        workspaceId: cleanWorkspaceId,
        identityType: resolvedIdentity,
        currentStep: typeof currentStep === "number" ? currentStep : 1,
        fields: fields && typeof fields === "object" ? fields : undefined,
      });

      res.json({ success: true, draft });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to skip onboarding" });
    }
  });

  // -------------------------------------------------------------------------
  // WORKSPACE LIFECYCLE, ACTIVATION, GUIDANCE & PUBLIC HANDOFF
  // -------------------------------------------------------------------------
  apiRouter.get(
    "/workspaces/:workspaceId/lifecycle",
    requireAuth,
    requireWorkspaceAccess,
    (req: any, res: Response) => {
      try {
        const summary = db.evaluateAndPersistWorkspaceLifecycle(req.params.workspaceId, req.user.id);
        if (!summary) {
          return res.status(404).json({ error: "Workspace not found" });
        }
        const emailReadiness = emailDeliveryService.getReadiness();
        res.json({
          success: true,
          summary,
          emailReadiness: {
            status: emailReadiness.status,
            activeProvider: emailReadiness.activeProvider,
          },
        });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "Failed to load lifecycle state" });
      }
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/lifecycle/events",
    requireAuth,
    requireWorkspaceAccess,
    (req: any, res: Response) => {
      try {
        const ws = db.getWorkspaceById(req.params.workspaceId);
        if (!ws) return res.status(404).json({ error: "Workspace not found" });

        const { eventType, idempotencyKey, source, entityType, entityId, attribution, payload } =
          req.body || {};
        const typeCheck = validateBoundedString(eventType, "eventType", {
          required: true,
          maxLength: 80,
        });
        const keyCheck = validateBoundedString(idempotencyKey, "idempotencyKey", {
          required: true,
          maxLength: 140,
        });
        if (!typeCheck.ok || !keyCheck.ok) {
          return res.status(400).json({ error: "eventType and idempotencyKey are required" });
        }

        const recorded = db.recordLifecycleEvent({
          userId: req.user.id,
          workspaceId: ws.id,
          identityType: ws.identityType,
          eventType: typeCheck.value,
          source: typeof source === "string" ? source.slice(0, 80) : undefined,
          idempotencyKey: keyCheck.value,
          entityType: typeof entityType === "string" ? entityType.slice(0, 80) : undefined,
          entityId: typeof entityId === "string" ? entityId.slice(0, 100) : undefined,
          attribution: attribution && typeof attribution === "object" ? attribution : undefined,
          payload: payload && typeof payload === "object" ? payload : undefined,
        });

        const summary = db.evaluateAndPersistWorkspaceLifecycle(ws.id, req.user.id);
        res.json({
          success: true,
          deduplicated: recorded.deduplicated,
          event: recorded.event,
          summary,
        });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Failed to record lifecycle event" });
      }
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/lifecycle/guidance/:guidanceId/dismiss",
    requireAuth,
    requireWorkspaceAccess,
    (req: any, res: Response) => {
      try {
        const guidanceIdCheck = validateBoundedString(req.params.guidanceId, "guidanceId", {
          required: true,
          maxLength: 120,
        });
        if (!guidanceIdCheck.ok) {
          return res.status(400).json({ error: guidanceIdCheck.error });
        }

        const rawAction = String(req.body?.action || "dismissed");
        const action =
          rawAction === "snoozed" || rawAction === "completed" ? rawAction : "dismissed";
        const snoozeDays =
          typeof req.body?.snoozeDays === "number" ? req.body.snoozeDays : undefined;
        const reason =
          typeof req.body?.reason === "string" ? req.body.reason.slice(0, 240) : undefined;

        const record = db.dismissGuidance({
          workspaceId: req.params.workspaceId,
          userId: req.user.id,
          guidanceId: guidanceIdCheck.value,
          action,
          snoozeDays,
          reason,
        });

        const summary = db.evaluateAndPersistWorkspaceLifecycle(req.params.workspaceId, req.user.id);
        res.json({ success: true, record, summary });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Failed to update guidance state" });
      }
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/lifecycle/handoff",
    requireAuth,
    requireWorkspaceAccess,
    (req: any, res: Response) => {
      try {
        const handoff = req.body?.handoff as PendingPublicHandoff | undefined;
        if (!handoff || typeof handoff !== "object") {
          return res.status(400).json({ error: "handoff payload is required" });
        }
        const result = db.applyPublicHandoffToWorkspace(
          req.params.workspaceId,
          req.user.id,
          handoff
        );
        const summary = db.evaluateAndPersistWorkspaceLifecycle(req.params.workspaceId, req.user.id);
        res.json({ success: true, ...result, summary });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Failed to apply workspace handoff" });
      }
    }
  );

  // -------------------------------------------------------------------------
  // MEMBERSHIP DISCOVERY & TRANSPARENCY + UNSUBSCRIBE
  // -------------------------------------------------------------------------
  apiRouter.get(
    "/workspaces/:workspaceId/membership-discovery",
    requireAuth,
    requireWorkspaceAccess,
    (req: any, res: Response) => {
      const discovery = db.getMembershipDiscovery(req.params.workspaceId);
      if (!discovery) {
        return res.status(404).json({ error: "Workspace not found" });
      }
      res.json({ success: true, discovery });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/notifications/unsubscribe",
    requireAuth,
    requireWorkspaceAccess,
    (req: any, res: Response) => {
      try {
        const nowIso = new Date().toISOString();
        const preferences = db.updateWorkspaceNotificationPreferences(req.params.workspaceId, {
          emailNotifications: false,
          weeklyDigestOptIn: false,
          digestFrequency: "off",
          unsubscribedAt: nowIso,
        });
        db.recordLifecycleEvent({
          userId: req.user.id,
          workspaceId: req.params.workspaceId,
          eventType: "retention.unsubscribed",
          source: "notification_preferences",
          idempotencyKey: `unsub:${req.params.workspaceId}:${nowIso.slice(0, 10)}`,
        });
        res.json({ success: true, preferences });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Failed to unsubscribe workspace" });
      }
    }
  );

  // -------------------------------------------------------------------------
  // ADMIN LIFECYCLE COMMAND CENTER
  // -------------------------------------------------------------------------
  apiRouter.get(
    "/admin/lifecycle/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      try {
        const outboxHealth = notificationService.getAdminHealth();
        const overview = db.getAdminLifecycleOverview(outboxHealth);
        res.json({ success: true, overview });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "Failed to load admin lifecycle overview" });
      }
    }
  );

  apiRouter.post(
    "/admin/lifecycle/evaluate",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      try {
        const triggerRetentionAlerts = Boolean(req.body?.triggerRetentionAlerts);
        const workspaceIds = Array.isArray(req.body?.workspaceIds)
          ? req.body.workspaceIds.map((id: unknown) => String(id))
          : undefined;
        const result = await runLifecycleEvaluationSweep({
          triggerRetentionAlerts,
          workspaceIds,
        });
        db.createAdminAuditLog({
          adminUserId: req.user.id,
          adminEmail: req.user.email,
          adminName: req.user.fullName,
          adminRole: req.user.systemRole || "admin",
          action: "LIFECYCLE_SWEEP_EXECUTED",
          targetType: "system",
          targetId: "lifecycle_engine",
          targetName: "Lifecycle & Activation Sweep",
          details: { ...result, triggerRetentionAlerts },
          ipAddress: req.ip || "127.0.0.1",
          result: "success",
        });
        const outboxHealth = notificationService.getAdminHealth();
        const overview = db.getAdminLifecycleOverview(outboxHealth);
        res.json({ success: true, sweep: result, overview });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "Lifecycle sweep failed" });
      }
    }
  );
}
