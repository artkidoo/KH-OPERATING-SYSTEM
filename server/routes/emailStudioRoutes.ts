/**
 * Email Studio Admin Routes (inside existing Admin HQ — Platform & Security)
 *
 * Security boundaries:
 * - Read routes (catalog, detail, preview, delivery-health): super_admin, admin, support.
 * - Mutation & test-send routes (publish, rollback, reset, test-send): super_admin, admin ONLY.
 * - Test sending is strictly restricted to the server-configured EMAIL_TEST_RECIPIENT inbox
 *   so Email Studio cannot be abused as an open email relay.
 * - Every mutation persists via db.flushPersistence() and writes an admin audit log entry.
 */

import type { Router, Response, NextFunction } from "express";
import { db, type UserRecord } from "../db";
import {
  emailDeliveryService,
  resolveAuthorizedTestEmailRecipient,
} from "../notifications/emailDeliveryService";
import {
  EMAIL_TEMPLATE_CATEGORIES,
  auditEmailTemplateMappings,
  buildSampleVariablesForTemplate,
  getEmailTemplateById,
  listEmailTemplateCatalog,
  renderEmailFromCatalog,
  validateEmailTemplateContent,
} from "../notifications/emailTemplateCatalog";
import { CANONICAL_NOTIFICATION_EVENTS, notificationService } from "../notifications/notificationService";

export interface EmailStudioRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (roles?: string[]) => (req: any, res: Response, next: NextFunction) => void;
  isFullSystemAdmin: (role?: string | null) => boolean;
}

export function registerEmailStudioRoutes(apiRouter: Router, deps: EmailStudioRouteDeps): void {
  const { requireAuth, requireAdmin } = deps;

  // 1. Template Library + Mapping Audit
  apiRouter.get(
    "/admin/email-studio/templates",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      try {
        const overrides = new Map(
          db.listEmailTemplateOverrides().map((ov) => [ov.templateId, ov])
        );
        const templates = listEmailTemplateCatalog().map((def) => {
          const override = overrides.get(def.id);
          const versionCount = db.listEmailTemplateVersions(def.id).length;
          return {
            id: def.id,
            name: def.name,
            category: def.category,
            description: def.description,
            mappedEvents: def.mappedEvents,
            hasCta: def.hasCta,
            ctaUrlVariable: def.ctaUrlVariable,
            protectedVariables: def.protectedVariables,
            variables: def.variables,
            defaults: def.defaults,
            activeContent:
              override && override.status === "published"
                ? {
                    subject: override.subject,
                    preheader: override.preheader,
                    headline: override.headline,
                    body: override.body,
                    ctaLabel: override.ctaLabel,
                    footerNote: override.footerNote,
                  }
                : def.defaults,
            isCustomized: Boolean(override && override.status === "published"),
            currentVersion: override?.versionNumber || 0,
            versionCount,
            updatedAt: override?.updatedAt || null,
            updatedByEmail: override?.updatedByEmail || null,
          };
        });

        const mappingAudit = auditEmailTemplateMappings([...CANONICAL_NOTIFICATION_EVENTS]);
        const emailConfig = emailDeliveryService.getConfig();
        const readiness = emailDeliveryService.getReadiness();

        res.json({
          success: true,
          categories: EMAIL_TEMPLATE_CATEGORIES,
          templates,
          mappingAudit,
          provider: {
            activeProvider: readiness.activeProvider,
            mode: readiness.mode,
            status: readiness.status,
            isTestMode: readiness.mode === "test_mode",
            configuredTestRecipient: emailConfig.testRecipient || null,
            fromAddress: emailConfig.fromAddress || null,
            issues: readiness.issues,
          },
        });
      } catch (err: any) {
        console.error("[Email Studio List Error]", err);
        res.status(500).json({ error: "Failed to load Email Studio templates." });
      }
    }
  );

  // 2. Template Detail + Version History
  apiRouter.get(
    "/admin/email-studio/templates/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: any, res: Response) => {
      const templateId = String(req.params.id || "").trim();
      const def = getEmailTemplateById(templateId);
      if (!def) {
        return res.status(404).json({ error: "Email template not found." });
      }
      const override = db.getEmailTemplateOverride(def.id);
      const versions = db.listEmailTemplateVersions(def.id);
      return res.json({
        success: true,
        template: {
          ...def,
          activeContent:
            override && override.status === "published"
              ? {
                  subject: override.subject,
                  preheader: override.preheader,
                  headline: override.headline,
                  body: override.body,
                  ctaLabel: override.ctaLabel,
                  footerNote: override.footerNote,
                }
              : def.defaults,
          isCustomized: Boolean(override && override.status === "published"),
          currentVersion: override?.versionNumber || 0,
          updatedAt: override?.updatedAt || null,
          updatedByEmail: override?.updatedByEmail || null,
        },
        versions,
      });
    }
  );

  // 3. Server-Rendered Live Preview (HTML + Plain Text) with sample data
  apiRouter.post(
    "/admin/email-studio/templates/:id/preview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: any, res: Response) => {
      const templateId = String(req.params.id || "").trim();
      const def = getEmailTemplateById(templateId);
      if (!def) {
        return res.status(404).json({ error: "Email template not found." });
      }
      const sampleVariables = buildSampleVariablesForTemplate(def);
      const override = db.getEmailTemplateOverride(def.id);

      const draft = req.body?.draft;
      let draftOverride: Record<string, string | undefined> | null = null;
      if (draft && typeof draft === "object") {
        const validated = validateEmailTemplateContent(def, draft);
        if (validated.ok === false) {
          return res.status(400).json({ error: validated.error });
        }
        draftOverride = {
          subject: validated.value.subject,
          preheader: validated.value.preheader,
          headline: validated.value.headline,
          body: validated.value.body,
          ctaLabel: validated.value.ctaLabel,
          footerNote: validated.value.footerNote,
        };
      }

      const rendered = renderEmailFromCatalog({
        templateId: def.id,
        variables: sampleVariables,
        override,
        draftOverride,
      });

      return res.json({
        success: true,
        preview: {
          templateId: def.id,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          usedOverride: rendered.usedOverride,
          versionNumber: rendered.versionNumber,
          sampleVariables,
        },
      });
    }
  );

  // 4. Publish Template Override (admin / super_admin ONLY)
  apiRouter.put(
    "/admin/email-studio/templates/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      const user = req.user as UserRecord;
      const templateId = String(req.params.id || "").trim();
      const def = getEmailTemplateById(templateId);
      if (!def) {
        return res.status(404).json({ error: "Email template not found." });
      }

      const validated = validateEmailTemplateContent(def, req.body || {});
      if (validated.ok === false) {
        return res.status(400).json({ error: validated.error });
      }

      const changeNote =
        typeof req.body?.changeNote === "string"
          ? req.body.changeNote.trim().slice(0, 240)
          : undefined;

      const { override, version } = db.saveEmailTemplateOverride({
        templateId: def.id,
        subject: validated.value.subject,
        preheader: validated.value.preheader,
        headline: validated.value.headline,
        body: validated.value.body,
        ctaLabel: validated.value.ctaLabel,
        footerNote: validated.value.footerNote,
        action: "publish",
        changeNote: changeNote || "Published via Admin HQ Email Studio",
        actorUserId: user.id,
        actorEmail: user.email,
        actorName: user.fullName,
      });

      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: "EMAIL_TEMPLATE_PUBLISHED",
        targetType: "system",
        targetId: def.id,
        targetName: def.name,
        details: {
          templateId: def.id,
          versionNumber: version.versionNumber,
          subject: override.subject,
          changeNote: version.changeNote,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      try {
        await db.flushPersistence();
      } catch (err: any) {
        console.error("[Email Studio Persist Error]", err);
        return res.status(503).json({
          error: "Template change could not be persisted durably.",
          code: "PERSISTENCE_WRITE_FAILED",
        });
      }

      return res.json({
        success: true,
        override,
        version,
        versions: db.listEmailTemplateVersions(def.id),
      });
    }
  );

  // 5. Rollback to Previous Version or Reset to Built-In Default
  apiRouter.post(
    "/admin/email-studio/templates/:id/rollback",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      const user = req.user as UserRecord;
      const templateId = String(req.params.id || "").trim();
      const def = getEmailTemplateById(templateId);
      if (!def) {
        return res.status(404).json({ error: "Email template not found." });
      }

      const mode = String(req.body?.mode || "version");
      if (mode === "default") {
        const reset = db.resetEmailTemplateOverride({
          templateId: def.id,
          actorUserId: user.id,
          actorEmail: user.email,
          actorName: user.fullName,
          reason:
            typeof req.body?.reason === "string"
              ? req.body.reason.trim().slice(0, 240)
              : "Reset to audited built-in default template",
        });
        db.createAdminAuditLog({
          adminUserId: user.id,
          adminEmail: user.email,
          adminName: user.fullName,
          adminRole: user.systemRole || "admin",
          action: "EMAIL_TEMPLATE_RESET_DEFAULT",
          targetType: "system",
          targetId: def.id,
          targetName: def.name,
          details: { templateId: def.id, hadOverride: reset },
          ipAddress: req.ip || "127.0.0.1",
          result: "success",
        });
        try {
          await db.flushPersistence();
        } catch {
          return res.status(503).json({
            error: "Rollback could not be persisted durably.",
            code: "PERSISTENCE_WRITE_FAILED",
          });
        }
        return res.json({
          success: true,
          isCustomized: false,
          activeContent: def.defaults,
          versions: db.listEmailTemplateVersions(def.id),
        });
      }

      const versionId = String(req.body?.versionId || "").trim();
      const target = db.getEmailTemplateVersionById(versionId);
      if (!target || target.templateId !== def.id) {
        return res.status(404).json({ error: "Requested template version not found." });
      }

      const validated = validateEmailTemplateContent(def, target);
      if (validated.ok === false) {
        return res.status(400).json({ error: `Cannot roll back to unsafe version: ${validated.error}` });
      }

      const { override, version } = db.saveEmailTemplateOverride({
        templateId: def.id,
        subject: validated.value.subject,
        preheader: validated.value.preheader,
        headline: validated.value.headline,
        body: validated.value.body,
        ctaLabel: validated.value.ctaLabel,
        footerNote: validated.value.footerNote,
        action: "rollback",
        changeNote: `Rolled back to version v${target.versionNumber}`,
        actorUserId: user.id,
        actorEmail: user.email,
        actorName: user.fullName,
      });

      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: "EMAIL_TEMPLATE_ROLLED_BACK",
        targetType: "system",
        targetId: def.id,
        targetName: def.name,
        details: {
          templateId: def.id,
          restoredFromVersion: target.versionNumber,
          newVersionNumber: version.versionNumber,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({
          error: "Rollback could not be persisted durably.",
          code: "PERSISTENCE_WRITE_FAILED",
        });
      }

      return res.json({
        success: true,
        isCustomized: true,
        override,
        version,
        versions: db.listEmailTemplateVersions(def.id),
      });
    }
  );

  // 6. Safe Test Send — restricted strictly to server-configured EMAIL_TEST_RECIPIENT
  apiRouter.post(
    "/admin/email-studio/templates/:id/test-send",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      const user = req.user as UserRecord;
      const templateId = String(req.params.id || "").trim();
      const def = getEmailTemplateById(templateId);
      if (!def) {
        return res.status(404).json({ error: "Email template not found." });
      }

      const recipientGuard = resolveAuthorizedTestEmailRecipient(req.body?.to);
      if (recipientGuard.ok === false) {
        return res.status(recipientGuard.status).json({
          error: recipientGuard.error,
          code: recipientGuard.code,
        });
      }
      const configuredRecipient = recipientGuard.recipient;

      const draft = req.body?.draft;
      let draftOverride: Record<string, string | undefined> | null = null;
      if (draft && typeof draft === "object") {
        const validated = validateEmailTemplateContent(def, draft);
        if (validated.ok === false) {
          return res.status(400).json({ error: validated.error });
        }
        draftOverride = {
          subject: validated.value.subject,
          preheader: validated.value.preheader,
          headline: validated.value.headline,
          body: validated.value.body,
          ctaLabel: validated.value.ctaLabel,
          footerNote: validated.value.footerNote,
        };
      }

      const sampleVariables = buildSampleVariablesForTemplate(def);
      const override = db.getEmailTemplateOverride(def.id);
      const rendered = renderEmailFromCatalog({
        templateId: def.id,
        variables: sampleVariables,
        override,
        draftOverride,
        testModeBanner: {
          originalRecipient: user.email,
          deliveredTo: configuredRecipient,
        },
      });

      const sendResult = await emailDeliveryService.sendEmail({
        to: configuredRecipient,
        subject: `[TEST] ${rendered.subject}`,
        text: rendered.text,
        html: rendered.html,
        idempotencyKey: `email_studio_test:${def.id}:${user.id}:${Date.now()}`,
        metadata: {
          eventType: "security.admin_action",
          emailStudioTemplateId: def.id,
          triggeredBy: user.id,
        },
      });

      db.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole || "admin",
        action: "EMAIL_STUDIO_TEST_SENT",
        targetType: "system",
        targetId: def.id,
        targetName: def.name,
        details: {
          templateId: def.id,
          recipient: configuredRecipient,
          deliveryStatus: sendResult.status,
          provider: sendResult.provider,
          simulated: sendResult.status === "simulated",
        },
        ipAddress: req.ip || "127.0.0.1",
        result: sendResult.success ? "success" : "failed",
      });

      const honestMessage =
        sendResult.status === "delivered"
          ? `Test email delivered via Resend to ${configuredRecipient}.`
          : sendResult.status === "test_sent"
          ? `Test email accepted in Resend test mode for ${configuredRecipient}.`
          : sendResult.status === "simulated"
          ? "Simulated in sandbox mode — no real external email was sent."
          : sendResult.status === "disabled"
          ? "Email delivery is disabled on this server (RESEND_API_KEY / EMAIL_FROM / APP_BASE_URL missing). No email was sent."
          : sendResult.error || "Test email delivery failed.";

      return res.status(sendResult.success || sendResult.status === "disabled" || sendResult.status === "simulated" ? 200 : 502).json({
        success: sendResult.success,
        status: sendResult.status,
        provider: sendResult.provider,
        recipient: configuredRecipient,
        messageId: sendResult.messageId || null,
        error: sendResult.error || null,
        message: honestMessage,
      });
    }
  );

  // 7. Delivery Monitor (reuses existing notificationService telemetry & outbox)
  apiRouter.get(
    "/admin/email-studio/delivery-health",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      try {
        const health = notificationService.getAdminHealth();
        const outboxRecords = db.getAllNotificationOutboxRecords().slice(0, 100);
        return res.json({ success: true, health, outboxRecords });
      } catch (err: any) {
        console.error("[Email Studio Delivery Health Error]", err);
        return res.status(500).json({ error: "Failed to load email delivery monitor." });
      }
    }
  );
}
